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

    // Check if discord_id is already linked
    const [existingLink] = await db.query(
      'SELECT * FROM players WHERE discord_id = ? LIMIT 1',
      [discordId]
    );

    if (existingLink && existingLink.length > 0) {
      return interaction.reply({ content: `⚠️ You are already linked to IGN: "${existingLink[0].display_name}".`, ephemeral: true });
    }

    // Look up the player
    const [player] = await db.query(
      'SELECT * FROM players WHERE display_name = ? LIMIT 1', 
      [ign]
    );

    if (player && player.length > 0) {
      // Update discord_id
      await db.query(
        'UPDATE players SET discord_id = ? WHERE display_name = ?', 
        [discordId, ign]
      );
    } else {
      // Create new player row
      await db.query(
        'INSERT INTO players (display_name, discord_id) VALUES (?, ?)', 
        [ign, discordId]
      );
    }

    // Get role ID from servers table via link_channel_id
    const [serverConfig] = await db.query(
      'SELECT role_id, link_channel_id FROM servers WHERE guild_id = ? LIMIT 1', 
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

    // Also log to the link_channel_id channel
    if (serverConfig && serverConfig.link_channel_id) {
      const linkChannel = interaction.guild.channels.cache.get(serverConfig.link_channel_id);
      if (linkChannel && linkChannel.isTextBased()) {
        const publicEmbed = new EmbedBuilder()
          .setTitle('✅ New Account Linked')
          .setDescription(`<@${discordId}> linked their Rust IGN: **${ign}**`)
          .setColor(0x00AE86)
          .setTimestamp();

        await linkChannel.send({ embeds: [publicEmbed] }).catch(console.error);
      }
    }
  }
};