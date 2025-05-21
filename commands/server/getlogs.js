const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('liveconsole')
    .setDescription('Stream live console logs to this channel')
    .addStringOption(option =>
      option.setName('server_id')
        .setDescription('The server identifier')
        .setRequired(true)
    ),

  async execute(interaction, client) {
    const server_id = interaction.options.getString('server_id');
    const channel = interaction.channel;

    client.consoleStreams = client.consoleStreams || new Map();
    if (client.consoleStreams.has(server_id)) {
      return interaction.reply({ content: '❌ A live console stream is already active for this server.', ephemeral: true });
    }

    client.consoleStreams.set(server_id, channel.id);
    await interaction.reply({ content: `📡 Now streaming live console logs from \`${server_id}\` to this channel.`, ephemeral: true });

    // Optional: Auto-stop after 10 minutes
    setTimeout(() => {
      client.consoleStreams.delete(server_id);
      channel.send(`🛑 Stopped live console stream for \`${server_id}\` (10 min timeout)`);
    }, 10 * 60 * 1000);
  }
};