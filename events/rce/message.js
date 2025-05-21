// Import necessary components from the rce.js library
const { RCEManager, LogLevel, RCEEvent } = require('rce.js');

// Export the message event handler module
module.exports = {
  name: RCEEvent.Message,

  // Asynchronous function to execute when a message event occurs
  async execute(data, rce, client) {
    const { server, message } = data;
    if (!server || !message) return;

    // Forward live logs to Discord if a stream is active
    if (client.consoleStreams?.get(server.identifier)) {
      const targetChannel = await client.channels.fetch(client.consoleStreams.get(server.identifier));
      if (targetChannel) {
        targetChannel.send(`\`\`\`${message}\`\`\``);
      }
    }
  },
};
