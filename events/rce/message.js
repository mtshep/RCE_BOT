// Import necessary components from the rce.js library
const { RCEManager, LogLevel, RCEEvent } = require('rce.js');

// Export the message event handler module
module.exports = {
  name: RCEEvent.Message,

  // Asynchronous function to execute when a message event occurs
  async execute(data, rce, client) {
    const { server, message } = data;
    if (!server || !message) return;

    client.serverLogs = client.serverLogs || new Map();
    if (!client.serverLogs.has(server.identifier)) {
      client.serverLogs.set(server.identifier, []);
    }

    const logs = client.serverLogs.get(server.identifier);
    logs.push(message);
    if (logs.length > 100) logs.shift(); // Keep only latest 100 lines
    client.serverLogs.set(server.identifier, logs);


    // Listen for the output of the player list command
    if (message.startsWith('global.playerlist')) {
      try {
        // Try to parse the output as JSON
        const jsonStart = message.indexOf('[');
        const jsonEnd = message.lastIndexOf(']');
        if (jsonStart !== -1 && jsonEnd !== -1) {
          const jsonStr = message.substring(jsonStart, jsonEnd + 1);
          const players = JSON.parse(jsonStr);
          // Log to console
          console.log(`[PlayerList] ${players.length} players online.`);
          // Send formatted message to Discord channel
          const channel = await client.channels.fetch('1374825361849843865');
          if (channel) {
            const lines = players.slice(0, 5).map((p, i) =>
              `${i + 1}. **${p.DisplayName}** - ❤️ ${p.Health.toFixed(0)}, 📶 ${p.Ping}ms, ⏱️ ${Math.floor(p.ConnectedSeconds)}s`
            );
            channel.send({
              content: `🧍 **Top 5 Online Players (${players.length} total):**\n${lines.join('\n')}`
            });
          }
        }
      } catch (err) {
        console.error('Failed to parse player list:', err);
      }
    }
  },
};
