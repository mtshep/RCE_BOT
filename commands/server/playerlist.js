const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

// Mock example data if not already defined
const servers = {
  'Example Server': ['Player1', 'Player2', 'Player3'] // example players
};
const serverNames = Object.keys(servers);

const getEmbed = (index) => {
  const server = serverNames[index];
  const players = servers[server];

  const pages = Math.ceil(players.length / 40);
  const fields = [];

  for (let i = 0; i < pages; i++) {
    const chunk = players.slice(i * 40, i * 40 + 40);
    fields.push({
      name: pages > 1 ? `Players (Page ${i + 1})` : 'Players',
      value: chunk.map(p => `• ${p}`).join('\n') || 'No players online',
    });
  }

  return new EmbedBuilder()
    .setTitle(`🌴 Dumz Paradise - Online Players`)
    .setDescription(`**Server:** ${server}\n**Online:** ${players.length}`)
    .addFields(fields)
    .setColor(0x00c896)
    .setFooter({ text: `Server ${index + 1} of ${serverNames.length}` });
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playerlist')
    .setDescription('Shows who is online on each server'),

  async execute(interaction) {
    // Build dropdown options for server selection
    const options = serverNames.map((name, idx) => ({
      label: name,
      value: idx.toString()
    }));

    const row = {
      type: 1,
      components: [{
        type: 3,
        custom_id: 'select_server',
        placeholder: 'Select a server',
        options: options
      }]
    };

    await interaction.reply({
      content: 'Select a server to view online players:',
      components: [row],
      ephemeral: true
    });

    const collector = interaction.channel.createMessageComponentCollector({
      filter: i => i.user.id === interaction.user.id,
      time: 60000
    });

    collector.on('collect', async i => {
      if (i.customId === 'select_server') {
        const index = parseInt(i.values[0], 10);
        const embed = getEmbed(index);

        const navRow = {
          type: 1,
          components: [
            {
              type: 2,
              style: 1,
              custom_id: 'prev_server',
              label: '⬅️ Previous',
              disabled: index <= 0
            },
            {
              type: 2,
              style: 1,
              custom_id: 'next_server',
              label: '➡️ Next',
              disabled: index >= serverNames.length - 1
            }
          ]
        };

        await i.update({ embeds: [embed], components: [navRow], ephemeral: true });

        // Navigation collector for this interaction
        const navCollector = interaction.channel.createMessageComponentCollector({
          filter: nav => nav.user.id === interaction.user.id &&
            (nav.customId === 'prev_server' || nav.customId === 'next_server'),
          time: 60000
        });

        let currentIndex = index;
        navCollector.on('collect', async nav => {
          if (nav.customId === 'prev_server') currentIndex = Math.max(currentIndex - 1, 0);
          if (nav.customId === 'next_server') currentIndex = Math.min(currentIndex + 1, serverNames.length - 1);
          const newEmbed = getEmbed(currentIndex);
          const newRow = {
            type: 1,
            components: [
              {
                type: 2,
                style: 1,
                custom_id: 'prev_server',
                label: '⬅️ Previous',
                disabled: currentIndex <= 0
              },
              {
                type: 2,
                style: 1,
                custom_id: 'next_server',
                label: '➡️ Next',
                disabled: currentIndex >= serverNames.length - 1
              }
            ]
          };
          await nav.update({ embeds: [newEmbed], components: [newRow], ephemeral: true });
        });
      }
    });
  }
};