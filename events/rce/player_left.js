// Import necessary components from the rce.js library
const { RCEManager, LogLevel, RCEEvent } = require('rce.js');

// Export the event handler module
module.exports = {
  name: RCEEvent.PlayerLeft,

  // Asynchronous function to execute when a player leaves the server
  async execute(data, rce, client) {
    await log_player_left(client, data.server.identifier, data.ign);
    try {
      await client.player_stats.set_player_online_status(data.ign, data.server, false);
      await client.functions.log(
        'info',
        `[PLAYER LEFT] ${data.ign} marked as offline in DB (Server: ${data.server.identifier})`
      );
    } catch (err) {
      await client.functions.log(
        'error',
        `Failed to set offline status for ${data.ign}: ${err.message}`
      );
    }
  },
};

// Helper function to log player leaving
async function log_player_left(client, server_id, ign) {
  // Utilize the logging function from the client to log the leave event
  await client.functions.log(
    'info',
    `\x1b[38;5;208m[${server_id}]\x1b[0m \x1b[32;1m[PLAYER LEFT]\x1b[0m \x1b[32;1m${ign}\x1b[0m Left The Server!`
  );
}
