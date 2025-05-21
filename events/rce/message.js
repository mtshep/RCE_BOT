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

    // Print the last 5 lines
    console.log(`\n[${server.identifier}] Last 5 logs:`);
    console.log(logs.slice(-5).join('\n'));
  },
};
