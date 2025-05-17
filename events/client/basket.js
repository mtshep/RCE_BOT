const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('basket')
    .setDescription('View your current Dumz Paradise basket'),
  async execute(interaction) {
    return interaction.reply({
      content: '🧺 Your basket feature is coming soon. (Live carts will be supported across sessions.)',
      ephemeral: true,
    });
  },
};