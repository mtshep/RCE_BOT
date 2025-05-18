// commands/settingspanel.js
const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('settingspanel')
    .setDescription('Display the server settings panel'),
  async execute(interaction, client) {
    const server_id = interaction.guild.id;

    const db_server = await client.functions.get_server(client, server_id);
    const settingsEmbed = await client.functions.create_settings_embed(client, db_server.identifier);

    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`edit_settings_${db_server.identifier}`)
        .setLabel('Edit')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`refresh_settings_${db_server.identifier}`)
        .setLabel('Refresh')
        .setStyle(ButtonStyle.Primary)
    );

    await interaction.reply({
      embeds: [settingsEmbed],
      components: [actionRow],
      ephemeral: true // or false if you want public
    });
  }
};