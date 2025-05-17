const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playerlist')
    .setDescription('Lists all players currently online, grouped by server'),

  async execute(interaction, client) {
    const [rows] = await client.database_connection.execute(
      `SELECT display_name, server FROM players WHERE online = 1`
    );

    if (!rows.length) {
      return interaction.reply('🌴 No players are currently online.');
    }

    // Group players by server
    const servers = {};
    for (const row of rows) {
      const server = row.server || 'Unknown';
      if (!servers[server]) servers[server] = [];
      servers[server].push(row.display_name);
    }

    const serverNames = Object.keys(servers);
    let page = 0;

    const getEmbed = (index) => {
      const server = serverNames[index];
      const players = servers[server];
      return new EmbedBuilder()
        .setTitle(`🌴 Dumz Paradise - Online Players`)
        .setDescription(`**Server:** ${server}\n**Online:** ${players.length}`)
        .addFields({
          name: 'Players',
          value: players.map(p => `• ${p}`).join('\n') || 'No players online',
        })
        .setColor(0x00c896)
        .setFooter({ text: `Page ${index + 1} of ${serverNames.length}` });
    };

    const backButton = new ButtonBuilder().setCustomId('back').setLabel('◀️').setStyle(ButtonStyle.Secondary);
    const nextButton = new ButtonBuilder().setCustomId('next').setLabel('▶️').setStyle(ButtonStyle.Secondary);

    const row = new ActionRowBuilder().addComponents(backButton, nextButton);
    const message = await interaction.reply({ embeds: [getEmbed(page)], components: [row], fetchReply: true });

    const collector = message.createMessageComponentCollector({
      time: 60000,
    });

    collector.on('collect', async (i) => {
      if (i.user.id !== interaction.user.id) {
        return i.reply({ content: 'Only the command user can navigate.', ephemeral: true });
      }

      i.customId === 'next' ? page++ : page--;
      if (page < 0) page = serverNames.length - 1;
      if (page >= serverNames.length) page = 0;

      await i.update({ embeds: [getEmbed(page)], components: [row] });
    });

    collector.on('end', async () => {
      if (message.editable) {
        await message.edit({ components: [] });
      }
    });
  },
};