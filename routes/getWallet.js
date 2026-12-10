const express = require('express');
const router = express.Router();
const authenticateToken = require('../middleware/authenticateToken');
const { eq } = require('drizzle-orm');
const { db } = require('../DifferentDatabases/index');
const { wallets } = require('../DifferentDatabases/mishmash_schema');

const { timedOp } = require('../utils/drizzleLog');

// GET /api/wallet
router.get('/api/wallet/getWalletinfo', authenticateToken, async (req, res) => {
    const userId = req.user.userId; 

    try {
        // Step 1: Fetch wallet
        const results = await timedOp('getWalletInfo.fetchWallet', () =>
            db.select().from(wallets).where(eq(wallets.userId, userId))
        );

        if (results.length === 0) {
            console.log("🆕 No wallet found, creating new wallet entry...");

            const now = new Date();

            // Step 2: Create new wallet. .returning() gives back the full row (incl. userWalletId),
            // replacing MySQL's insertId + the follow-up SELECT. onConflictDoNothing relies on the
            // UNIQUE("userId") constraint: if a concurrent request created the wallet first, nothing is
            // inserted and we fall through to read the existing one instead of creating a duplicate.
            let [wallet] = await timedOp('getWalletInfo.createWallet', () =>
                db
                    .insert(wallets)
                    .values({
                        userId,
                        balance: '0.00',
                        currency: 'USD',
                        status: 'active',
                        createdAt: now,
                        updatedAt: now,
                    })
                    .onConflictDoNothing({ target: wallets.userId })
                    .returning()
            );

            if (!wallet) {
                // Lost the race: the wallet now exists, so return it like the normal "exists" path
                const [existing] = await timedOp('getWalletInfo.refetchWallet', () =>
                    db.select().from(wallets).where(eq(wallets.userId, userId))
                );

                if (!existing) {
                    console.error('❌ Wallet created but failed to fetch wallet info');
                    return res.status(500).json({ ServerNote: 'Wallet created but failed to fetch wallet info.' }); // 500: Internal Server Error
                }

                return res.status(200).json({
                    ServerNote: 'Wallet info fetched!!!',
                    walletInfo: existing,
                }); // 200: OK
            }

            return res.status(201).json({
                ServerNote: 'Wallet created!',
                walletInfo: wallet,
            }); // 201: Resource Created
        }

        // ✅ Wallet exists
        return res.status(200).json({
            ServerNote: 'Wallet info fetched!!!',
            walletInfo: results[0],
        }); // 200: OK

  } catch (error) {
    // Log the error and send a response
    console.error(`[Wallet] Error: ${error.message}.`); // Server logs
    return res.status(500).json({ ServerNote: 'Internal server error while fetching wallet!' }); // 500: Internal Server Error
  }

});

module.exports = router;

// const express = require('express');
// const router = express.Router();
// const authenticateToken = require('../middleware/authenticateToken');
// const { runDbQuery } = require('../utils/mySqlQuery');

// // GET /api/wallet
// router.get('/api/wallet/getWalletinfo', authenticateToken, async (req, res) => {
//     const userId = req.user.userId; 

//     try {
//         // Step 1: Fetch wallet
//         const results = await runDbQuery(
//             'SELECT * FROM wallets WHERE userId = ?',
//             [userId]
//         );

//         if (results.length === 0) {
//             console.log("🆕 No wallet found, creating new wallet entry...");

//             const newWallet = {
//                 userId,
//                 balance: 0,
//                 currency: 'USD',
//                 status: 'active',
//             };

//             // Step 2: Create new wallet
//             const insertResult = await runDbQuery(
//                 'INSERT INTO wallets (userId, balance, currency, status) VALUES (?, ?, ?, ?)',
//                 [newWallet.userId, newWallet.balance, newWallet.currency, newWallet.status]
//             );

//             // Step 3: Fetch the newly created wallet to get actual timestamps
//             const [wallet] = await runDbQuery(
//                 'SELECT * FROM wallets WHERE userWalletId = ?',
//                 [insertResult.insertId]
//             );

//             if (!wallet) {
//                 console.error('❌ Wallet created but failed to fetch wallet info');
//                 return res.status(500).json({ ServerNote: 'Wallet created but failed to fetch wallet info.' }); // 500: Internal Server Error
//             }

//             return res.status(201).json({
//                 ServerNote: 'Wallet created!',
//                 walletInfo: wallet,
//             }); // 201: Resource Created
//         }

//         // ✅ Wallet exists
//         return res.status(200).json({
//             ServerNote: 'Wallet info fetched!!!',
//             walletInfo: results[0],
//         }); // 200: OK

//   } catch (error) {
//     // Log the error and send a response
//     console.error(`[Wallet] Error: ${error.message}.`); // Server logs
//     return res.status(500).json({ ServerNote: 'Internal server error while fetching wallet!' }); // 500: Internal Server Error
//   }

// });

// module.exports = router;

