

const { SlashCommandBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, EmbedBuilder } = require('discord.js');
const db = require('../../utils/database'); // Adjust path as needed

module.exports = {
  data: new SlashCommandBuilder()
    .setName('linkaccount')
    .setDescription('Link your Rust IGN to your Discord account'),
  
  async execute(interaction) {
    const modal = new ModalBuilder()
      .setCustomId('linkaccountModal')
      .setTitle('Link Your Rust Account');

    const ignInput = new TextInputBuilder()
      .setCustomId('ign')
      .setLabel("What's your in-game name?")
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    const firstActionRow = new ActionRowBuilder().addComponents(ignInput);
    modal.addComponents(firstActionRow);

    await interaction.showModal(modal);
  },

  async handleModal(interaction) {
    if (interaction.customId !== 'linkaccountModal') return;

    const ign = interaction.fields.getTextInputValue('ign');
    const discordId = interaction.user.id;
    const guildId = interaction.guild.id;

    // Look up the player
    const [player] = await db.query(
      'SELECT * FROM players WHERE display_name = ? LIMIT 1', 
      [ign]
    );

    if (!player) {
      return interaction.reply({ content: `⚠️ No player found with IGN "${ign}".`, ephemeral: true });
    }

    // Update discord_id
    await db.query(
      'UPDATE players SET discord_id = ? WHERE display_name = ?', 
      [discordId, ign]
    );

    // Get role ID from servers table via link_channel_id
    const [serverConfig] = await db.query(
      'SELECT role_id FROM servers WHERE guild_id = ? LIMIT 1', 
      [guildId]
    );

    if (serverConfig && serverConfig.role_id) {
      const role = interaction.guild.roles.cache.get(serverConfig.role_id);
      const member = await interaction.guild.members.fetch(discordId).catch(() => null);
      if (member && role) {
        await member.roles.add(role).catch(console.error);
      }
    }

    const embed = new EmbedBuilder()
      .setTitle('🎉 Welcome to the Crew!')
      .setDescription(`You’ve successfully linked your Rust IGN: **${ign}**`)
      .setColor(0x00AE86);

    await interaction.reply({ embeds: [embed], ephemeral: true });
  }
};