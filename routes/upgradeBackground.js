const express = require('express');
const router = express.Router();
const { eq, desc, sql } = require('drizzle-orm');
const { db } = require('../DifferentDatabases/index');
const { rewards, userBackgroundUpgrades, backgroundUpgradesAssets } = require('../DifferentDatabases/mishmash_schema');
const authenticateToken = require('../middleware/authenticateToken');
const { getUpgradeCost, getNextLevel, isLevelOwned } = require('../utils/backgroundUpgradeUtils'); 

const { timedOp } = require('../utils/drizzleLog');

router.post('/api/background/upgrade', authenticateToken, async (req, res) => {
  const userId = req.user.userId;

  try {

    // Step 1: figure out next level and it's ownership
    const { nextLevel } = await getNextLevel(userId); // Get next level in the rotation
    const owned = await isLevelOwned(userId, nextLevel); // Check if owned

    // Step 2: Fetch asset info for next level
    const assetResults = await timedOp('upgradeBackground.fetchAsset', () =>
      db
        .select({ assetName: backgroundUpgradesAssets.assetName, assetUrl: backgroundUpgradesAssets.cdnUrl })
        .from(backgroundUpgradesAssets)
        .where(eq(backgroundUpgradesAssets.level, nextLevel))
    );

    if (assetResults.length === 0) {
      return res.status(404).json({ success: false, message: 'Asset not found for this level.' }); // 404: Not Found
    }

    const { assetName, assetUrl } = assetResults[0];

    if (owned) {
      // Already owned: just rotate by updating only the currentLevel
      await timedOp('upgradeBackground.rotateLevel', () =>
        db
          .update(userBackgroundUpgrades)
          .set({ currentLevel: nextLevel, upgradedAt: new Date() })
          .where(eq(userBackgroundUpgrades.userId, userId))
          .returning({ userId: userBackgroundUpgrades.userId })
      );

      return res.json({
        success: true,
        message: `Background rotated to level ${nextLevel}`,
        newLevel: nextLevel,
        assetName,
        assetUrl,
        owned: true
      });
    }

    // Step 3: Not owned: try to buy
    const upgradeCost = getUpgradeCost(nextLevel);
    const levelBit = 1 << nextLevel; // Sets the bit for the new level

    // The coin check happens INSIDE the transaction, under a per-user advisory lock (the same lock
    // sendReward.js takes), because the balance is a ledger (latest rewards row), so two concurrent
    // upgrades/claims can't both read the same stale balance.
    // Business-rule failures return a { status, body } descriptor (nothing has been written yet);
    // thrown errors roll the transaction back automatically.
    const outcome = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'rewards:' + userId}))`);

      // Get current coins
      const coinResults = await timedOp('upgradeBackground.fetchCoins', () =>
        tx
          .select({ totalCoins: rewards.totalCoins })
          .from(rewards)
          .where(eq(rewards.userId, userId))
          .orderBy(sql`${rewards.createdAt} DESC NULLS LAST`, desc(rewards.id))
          .limit(1)
      );

      const totalCoins = coinResults.length > 0 ? coinResults[0].totalCoins : 0;

      if (totalCoins < upgradeCost) {
        return {
          status: 400,
          body: {
            success: false,
            message: 'Not enough coins to unlock this background.',
            required: upgradeCost,
            current: totalCoins
          }
        }; // 400 Bad Request
      }

      const newTotalCoins = totalCoins - upgradeCost; // The new updated total
      const now = new Date();

      // Step 4: Deduct coins by inserting new reward record with updated total
      await timedOp('upgradeBackground.deductCoins', () =>
        tx
          .insert(rewards)
          .values({ userId, rewardCoins: -upgradeCost, totalCoins: newTotalCoins, createdAt: now })
          .returning({ id: rewards.id })
      );

      // Step 5: Insert or update user's background level (real upsert, relies on the UNIQUE("userId") constraint)
      await timedOp('upgradeBackground.upsertUpgrade', () =>
        tx
          .insert(userBackgroundUpgrades)
          .values({ userId, currentLevel: nextLevel, ownedLevels: levelBit, upgradedAt: now })
          .onConflictDoUpdate({
            target: userBackgroundUpgrades.userId,
            set: {
              currentLevel: nextLevel,
              ownedLevels: sql`COALESCE(${userBackgroundUpgrades.ownedLevels}, 0) | ${levelBit}`,
              upgradedAt: now,
            },
          })
          .returning({ userId: userBackgroundUpgrades.userId })
      );

      return {
        status: 200,
        body: {
          success: true,
          message: `Background unlocked and rotated to level ${nextLevel}!`,
          newLevel: nextLevel,
          assetName,
          assetUrl,
          owned: true,
          remainingCoins: newTotalCoins
        }
      };
    });

    return res.status(outcome.status).json(outcome.body);

  } catch (error) {
    // db.transaction has already rolled back by the time we get here
    console.error('[BackgroundUpgrade] Error: ', error); // Server logs
    return res.status(500).json({
      success: false,
      ServerNote: "Internal server error while upgrading background!"
    }); // 500: Internal Server Error

  }
    
});

module.exports = router;

// const express = require('express');
// const router = express.Router();
// const { runDbQuery } = require('../utils/mySqlQuery');
// // For Vercel deployment, we switch to a pure JavaScript MySQL client that doesn't require native bindings, ensuring compatibility and ease of deployment.
// // const mysqlpool = require('../DifferentDatabases/MySQL');
// const mysqlpool = require('../DifferentDatabases/vercelMySQL');
// const authenticateToken = require('../middleware/authenticateToken');
// const { getUpgradeCost, getNextLevel, isLevelOwned } = require('../utils/backgroundUpgradeUtils'); 

// router.post('/api/background/upgrade', authenticateToken, async (req, res) => {
//   const userId = req.user.userId;

//   let connection;
//   let transactionStarted = false;

//   try {

//     // Step 1: figure out next level and it's ownership
//     const { nextLevel } = await getNextLevel(userId); // Get next level in the rotation
//     const owned = await isLevelOwned(userId, nextLevel); // Check if owned

//     // Step 2: Fetch asset info for next level
//     const assetResults = await runDbQuery(
//       'SELECT assetName, CDN_URL FROM background_upgrades_assets WHERE level = ?',
//       [nextLevel]
//     );

//     if (assetResults.length === 0) {
//       return res.status(404).json({ success: false, message: 'Asset not found for this level.' }); // 404: Not Found
//     }

//     const { assetName, CDN_URL: assetUrl } = assetResults[0];

//     if (owned) {
//       // Already owned: just rotate by updating only the currentLevel
//       await runDbQuery(
//         `UPDATE user_background_upgrades 
//         SET currentLevel = ?, upgradedAt = NOW()
//         WHERE userId = ?`,
//         [nextLevel, userId]
//       );

//       return res.json({
//         success: true,
//         message: `Background rotated to level ${nextLevel}`,
//         newLevel: nextLevel,
//         assetName,
//         assetUrl,
//         owned: true
//       });
//     }

//     // Step 3: Not owned: try to buy
//     const upgradeCost = getUpgradeCost(nextLevel);

//     // Get current coins
//     const coinResults = await runDbQuery(
//       'SELECT totalCoins FROM rewards WHERE userId = ? ORDER BY createdAt DESC LIMIT 1',
//       [userId]
//     );

//     const totalCoins = coinResults.length > 0 ? coinResults[0].totalCoins : 0;

//     if (totalCoins < upgradeCost) {
//       return res.status(400).json({
//         success: false,
//         message: 'Not enough coins to unlock this background.',
//         required: upgradeCost,
//         current: totalCoins
//       }); // 400 Bad Request
//     }

//     // Start transaction here to ensure atomicity for sensitive changes
//     // Begin transaction for purchase using connection directly and flag it
//     connection = await mysqlpool.promise().getConnection();
//     await connection.beginTransaction();
//     transactionStarted = true;

//     const newTotalCoins = totalCoins - upgradeCost; // The new updated total

//     // Step 4: Deduct coins by inserting new reward record with updated total
//     await connection.query(
//       'INSERT INTO rewards (userId, rewardCoins, totalCoins) VALUES (?, ?, ?)',
//       [userId, -upgradeCost, newTotalCoins]
//     );
    
//     // Step 5: Insert or update user's background level and commit
//     await connection.query(
//       `INSERT INTO user_background_upgrades 
//         (userId, currentLevel, ownedLevels, upgradedAt) 
//       VALUES (?, ?, ?, NOW()) 
//       ON DUPLICATE KEY UPDATE 
//         currentLevel = VALUES(currentLevel), 
//         ownedLevels = ownedLevels | VALUES(ownedLevels),
//         upgradedAt = NOW()`,
//         [userId, nextLevel, 1 << nextLevel] // Last entry sets the bit for the new level
//     );
//     await connection.commit();

//     return res.json({
//       success: true,
//       message: `Background unlocked and rotated to level ${nextLevel}!`,
//       newLevel: nextLevel,
//       assetName,
//       assetUrl,
//       owned: true,
//       remainingCoins: newTotalCoins
//     });

//   } catch (error) {
//     if (connection && transactionStarted) await connection.rollback();

//     console.error('[BackgroundUpgrade] Error: ', error); // Server logs
//     return res.status(500).json({
//       success: false,
//       ServerNote: "Internal server error while upgrading background!"
//     }); // 500: Internal Server Error

//   } finally {
//     if (connection) connection.release();
//   }
    
// });

// module.exports = router;
