const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playerlisttest')
    .setDescription('Request and display the current player list for a Rust server'),

  async execute(interaction) {
    try {
      const command = 'global.playerlist';

      console.log('RCE object:', interaction.client.rce);
      console.log('Session:', interaction.client.session);

      let result;
      if (interaction.client.rce.command && typeof interaction.client.rce.command.send === 'function') {
        result = await interaction.client.rce.command.send(
          interaction.client.session,
          process.env.SERVER_ID,
          command
        );
      } else {
        result = await interaction.client.rce.servers.command(
          process.env.SERVER_ID,
          command
        );
      }

      console.log('📥 Server response:', result);

      await interaction.reply({
        content: `📡 Player list requested with \`${command}\`.`,
        ephemeral: true
      });
    } catch (err) {
      console.error('[playerlisttest command error]', err.message);
      await interaction.reply({
        content: `❌ Failed to request player list: ${err.message}`,
        ephemeral: true
      });
    }
  }
};