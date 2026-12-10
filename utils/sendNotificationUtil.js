const axios = require('axios');
const { eq, sql } = require('drizzle-orm');
const { db } = require('../DifferentDatabases/index');
const { userPushTokens } = require('../DifferentDatabases/mishmash_schema');

const { timedOp } = require('./drizzleLog');

function tokenLabel(token) {
    if (!token) return '[empty token]';
    return `${token.slice(0, 12)}...${token.slice(-8)}`;
}

function getExpoErrorMessage(responseData) {
    const ticket = Array.isArray(responseData?.data)
        ? responseData.data[0]
        : responseData?.data;

    const messages = [
        ticket?.message,
        ticket?.details?.message,
        ticket?.details?.error,
        responseData?.message,
        responseData?.errors?.[0]?.message
    ].filter(Boolean);

    return messages.join(' | ') || 'Expo returned an unknown error';
}

function isInvalidExpoToken(responseData) {
    const ticket = Array.isArray(responseData?.data)
        ? responseData.data[0]
        : responseData?.data;

    const errorValues = [
        ticket?.details?.error,
        ticket?.message,
        ticket?.details?.message,
        responseData?.errors?.[0]?.message
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

    return (
        errorValues.includes('devicenotregistered') ||
        errorValues.includes('not a registered') ||
        errorValues.includes('not registered') ||
        errorValues.includes('not a valid')
    );
}

async function removeInvalidToken(token) {
    try {
        // .returning() replaces MySQL's affectedRows: the number of returned rows = rows deleted
        const deletedRows = await timedOp('removeInvalidToken.deleteToken', () =>
            db
                .delete(userPushTokens)
                .where(eq(userPushTokens.expoPushToken, token))
                .returning({ userId: userPushTokens.userId })
        );

        if (deletedRows.length === 0) {
            console.warn(
                `[DB] No token was deleted. Token was not found: ${tokenLabel(token)}`
            );

            return {
                deleted: false,
                message: 'Token was not found in the database'
            };
        }

        console.log(
            `[DB] Deleted invalid Expo token: ${tokenLabel(token)}`
        );

        return {
            deleted: true,
            message: 'Invalid token deleted from database'
        };
    } catch (error) {
        // Drizzle wraps driver errors; the Postgres code/message live on error.cause
        const pgErr = error.cause || error;
        console.error(
            `[DB] Failed to delete invalid token ${tokenLabel(token)}:`,
            {
                code: pgErr.code,
                message: pgErr.message
            }
        );

        return {
            deleted: false,
            message: `Database deletion failed: ${pgErr.message}`
        };
    }
}

/**
 * Sends an Expo push notification to a user by email.
 * @param {string} email - The user's email.
 * @param {string} title - The notification title.
 * @param {string} body - The notification body.
 * @returns {Promise<{success: boolean, message: string, data?: any}>}
 */
async function sendExpoNotification(email, title, body) {
    try {
        // NULLS LAST keeps MySQL's ordering (Postgres puts NULLs first on DESC by default)
        const results = await timedOp('sendExpoNotification.fetchToken', () =>
            db
                .select({ expoPushToken: userPushTokens.expoPushToken })
                .from(userPushTokens)
                .where(eq(userPushTokens.email, email))
                .orderBy(sql`${userPushTokens.updatedAt} DESC NULLS LAST`)
                .limit(1)
        );

        if (!results.length) {
            return { success: false, message: 'User not registered' };
        }

        const token = results[0].expoPushToken;
        return await sendExpoNotificationByToken(token, title, body);
    } catch (error) {
        return { success: false, message: 'Failed to fetch token' };
    }
}

/**
 * Sends an Expo push notification directly to a token.
 */
async function sendExpoNotificationByToken(token, title, body) {   
    try {
        const response = await axios.post('https://exp.host/--/api/v2/push/send',
            {
                to: token,
                sound: 'default',
                title,
                body,
                channelId: 'default',
                priority: 'high', // optional, but helps for reliability on Android
                badge: 0 // optional, can be set if needed
            },
            {
                headers: {
                    Accept: 'application/json',
                    'Accept-Encoding': 'gzip, deflate',
                    'Content-Type': 'application/json',
                },
                timeout: 15000 // 15 seconds timeout
            }
        );

        // Get the direct ticket result object from the array
        const responseData = response.data;
        const ticket = Array.isArray(responseData?.data)
            ? responseData.data[0]
            : responseData?.data;

        // Raw message for logging purposes
        const success = ticket?.status === 'ok';
        const message = success
            ? 'Sent notification successfully'
            : getExpoErrorMessage(responseData);

        console.log('[Expo] Notification response:', {
            token: tokenLabel(token),
            status: ticket?.status || 'missing',
            ticketId: ticket?.id || null,
            message,
            response: responseData
        });

        if (isInvalidExpoToken(responseData)) {
            const deletion = await removeInvalidToken(token);

            return {
                success: false,
                message: `${message}. ${deletion.message}`,
                data: responseData,
                deleted: deletion.deleted
            };
        }

        return {
            success,
            message,
            data: responseData
        };
    } catch (error) {
        const responseData = error.response?.data;
        const message = responseData
            ? getExpoErrorMessage(responseData)
            : error.message;

        console.error('[Expo] Notification request failed:', {
            token: tokenLabel(token),
            httpStatus: error.response?.status || null,
            message,
            response: responseData || null
        });

        if (responseData && isInvalidExpoToken(responseData)) {
            const deletion = await removeInvalidToken(token);

            return {
                success: false,
                message: `${message}. ${deletion.message}`,
                data: responseData,
                deleted: deletion.deleted
            };
        }

        return {
            success: false,
            message: `HTTP Error: ${message}`,
            data: responseData || null
        }; 
    }
}

module.exports = { sendExpoNotification, sendExpoNotificationByToken };

// const axios = require('axios');
// // For Vercel deployment, we switch to a pure JavaScript MySQL client that doesn't require native bindings, ensuring compatibility and ease of deployment.
// // const mysqlpool = require('../DifferentDatabases/MySQL');
// const mysqlpool = require('../DifferentDatabases/vercelMySQL');
// const { runDbQuery } = require('./mySqlQuery');

// function tokenLabel(token) {
//     if (!token) return '[empty token]';
//     return `${token.slice(0, 12)}...${token.slice(-8)}`;
// }

// function getExpoErrorMessage(responseData) {
//     const ticket = Array.isArray(responseData?.data)
//         ? responseData.data[0]
//         : responseData?.data;

//     const messages = [
//         ticket?.message,
//         ticket?.details?.message,
//         ticket?.details?.error,
//         responseData?.message,
//         responseData?.errors?.[0]?.message
//     ].filter(Boolean);

//     return messages.join(' | ') || 'Expo returned an unknown error';
// }

// function isInvalidExpoToken(responseData) {
//     const ticket = Array.isArray(responseData?.data)
//         ? responseData.data[0]
//         : responseData?.data;

//     const errorValues = [
//         ticket?.details?.error,
//         ticket?.message,
//         ticket?.details?.message,
//         responseData?.errors?.[0]?.message
//     ]
//         .filter(Boolean)
//         .join(' ')
//         .toLowerCase();

//     return (
//         errorValues.includes('devicenotregistered') ||
//         errorValues.includes('not a registered') ||
//         errorValues.includes('not registered') ||
//         errorValues.includes('not a valid')
//     );
// }

// async function removeInvalidToken(token) {
//     try {
//         const result = await runDbQuery(
//             'DELETE FROM user_push_tokens WHERE expoPushToken = ?',
//             [token]
//         );

//         const affectedRows = result?.affectedRows || 0;

//         if (affectedRows === 0) {
//             console.warn(
//                 `[DB] No token was deleted. Token was not found: ${tokenLabel(token)}`
//             );

//             return {
//                 deleted: false,
//                 message: 'Token was not found in the database'
//             };
//         }

//         console.log(
//             `[DB] Deleted invalid Expo token: ${tokenLabel(token)}`
//         );

//         return {
//             deleted: true,
//             message: 'Invalid token deleted from database'
//         };
//     } catch (error) {
//         console.error(
//             `[DB] Failed to delete invalid token ${tokenLabel(token)}:`,
//             {
//                 code: error.code,
//                 message: error.message,
//                 sqlMessage: error.sqlMessage
//             }
//         );

//         return {
//             deleted: false,
//             message: `Database deletion failed: ${error.message}`
//         };
//     }
// }

// /**
//  * Sends an Expo push notification to a user by email.
//  * @param {string} email - The user's email.
//  * @param {string} title - The notification title.
//  * @param {string} body - The notification body.
//  * @returns {Promise<{success: boolean, message: string, data?: any}>}
//  */
// async function sendExpoNotification(email, title, body) {
//     try {
//         const results = await runDbQuery(
//             'SELECT expoPushToken FROM user_push_tokens WHERE email = ? ORDER BY updatedAt DESC LIMIT 1',
//             [email]
//         );

//         if (!results.length) {
//             return { success: false, message: 'User not registered' };
//         }

//         const token = results[0].expoPushToken;
//         return await sendExpoNotificationByToken(token, title, body);
//     } catch (error) {
//         return { success: false, message: 'Failed to fetch token' };
//     }
// }

// /**
//  * Sends an Expo push notification directly to a token.
//  */
// async function sendExpoNotificationByToken(token, title, body) {   
//     try {
//         const response = await axios.post('https://exp.host/--/api/v2/push/send',
//             {
//                 to: token,
//                 sound: 'default',
//                 title,
//                 body,
//                 channelId: 'default',
//                 priority: 'high', // optional, but helps for reliability on Android
//                 badge: 0 // optional, can be set if needed
//             },
//             {
//                 headers: {
//                     Accept: 'application/json',
//                     'Accept-Encoding': 'gzip, deflate',
//                     'Content-Type': 'application/json',
//                 },
//                 timeout: 15000 // 15 seconds timeout
//             }
//         );

//         // Get the direct ticket result object from the array
//         const responseData = response.data;
//         const ticket = Array.isArray(responseData?.data)
//             ? responseData.data[0]
//             : responseData?.data;

//         // Raw message for logging purposes
//         const success = ticket?.status === 'ok';
//         const message = success
//             ? 'Sent notification successfully'
//             : getExpoErrorMessage(responseData);

//         console.log('[Expo] Notification response:', {
//             token: tokenLabel(token),
//             status: ticket?.status || 'missing',
//             ticketId: ticket?.id || null,
//             message,
//             response: responseData
//         });

//         if (isInvalidExpoToken(responseData)) {
//             const deletion = await removeInvalidToken(token);

//             return {
//                 success: false,
//                 message: `${message}. ${deletion.message}`,
//                 data: responseData,
//                 deleted: deletion.deleted
//             };
//         }

//         return {
//             success,
//             message,
//             data: responseData
//         };
//     } catch (error) {
//         const responseData = error.response?.data;
//         const message = responseData
//             ? getExpoErrorMessage(responseData)
//             : error.message;

//         console.error('[Expo] Notification request failed:', {
//             token: tokenLabel(token),
//             httpStatus: error.response?.status || null,
//             message,
//             response: responseData || null
//         });

//         if (responseData && isInvalidExpoToken(responseData)) {
//             const deletion = await removeInvalidToken(token);

//             return {
//                 success: false,
//                 message: `${message}. ${deletion.message}`,
//                 data: responseData,
//                 deleted: deletion.deleted
//             };
//         }

//         return {
//             success: false,
//             message: `HTTP Error: ${message}`,
//             data: responseData || null
//         }; 
//     }
// }

// module.exports = { sendExpoNotification, sendExpoNotificationByToken };
