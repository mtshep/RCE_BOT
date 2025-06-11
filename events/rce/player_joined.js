// Import necessary components from the rce.js library
const { RCEManager, LogLevel, RCEEvent } = require('rce.js');
// Load environment variables from the .env file
require('dotenv').config();

// Export the event handler module
module.exports = {
  name: RCEEvent.PlayerJoined,

  // Asynchronous function to execute when a player joins the server
  async execute(data, rce, client) {
    // Query the database to fetch all active servers
    const [active_servers] = await client.database_connection.query(
      `SELECT identifier FROM servers WHERE active = 1`
    );

    if (!active_servers || active_servers.length === 0) {
      await client.functions.log(
        'warn',
        'No active servers found in the database.'
      );
      return;
    }

    // Iterate through all active servers
    for (const server of active_servers) {
      const current_server = await client.functions.get_server(
        client,
        server.identifier
      );

      await log_player_joined(client, data, server.identifier);
      await insert_or_update_player(client, data, server.identifier);

      try {
        await client.player_stats.set_player_online_status(
          data.ign,
          server.identifier,
          true
        );
        await client.functions.log(
          'info',
          `[PLAYER JOINED] ${data.ign} marked as online in DB (Server: ${server.identifier})`
        );
      } catch (err) {
        await client.functions.log(
          'error',
          `Failed to set online status for ${data.ign} on server ${server.identifier}: ${err.message}`
        );
      }
    }
  },
};

// Helper function to log player joining
async function log_player_joined(client, data, server_identifier) {
  await client.functions.log(
    'info',
    `\x1b[38;5;208m[${server_identifier}]\x1b[0m \x1b[32;1m[PLAYER JOINED]\x1b[0m ${data.ign} Joined The Server!`
  );
}

// Helper function to insert or update player in the database
async function insert_or_update_player(client, data, server_identifier) {
  await client.player_stats.insert_player(data.ign, server_identifier);
}