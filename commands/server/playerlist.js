const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

let serverNames = [];
let servers = {};

const getEmbed = (index) => {
  const server = serverNames[index];
  // Sort players alphabetically
  const players = [...servers[server]].sort((a, b) => a.localeCompare(b));

  const pages = Math.ceil(players.length / 40);
  const fields = [];

  for (let i = 0; i < pages; i++) {
    const chunk = players.slice(i * 40, i * 40 + 40);
    const fieldValue = chunk.length
      ? chunk.map(p => `• ${p} — 🟢 Online`).join('\n')
      : 'No players online';

    // Ensure field value does not exceed 1024 chars (Discord's limit)
    if (fieldValue.length > 1024) {
      fields.push({
        name: `Players (Page ${i + 1})`,
        value: fieldValue.slice(0, 1021) + '...',
      });
    } else {
      fields.push({
        name: `Players (Page ${i + 1})`,
        value: fieldValue,
      });
    }
  }

  return new EmbedBuilder()
    .setTitle(`🌴 Dumz Paradise - ${players.length} Online`)
    .setDescription(`**Server:** ${server}`)
    .addFields(fields)
    .setColor(0x00c896)
    .setFooter({ text: `Server ${index + 1} of ${serverNames.length}` });
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playerlist')
    .setDescription('Shows who is online on each server'),

  async execute(interaction, client) {
    const [serverRows] = await client.database_connection.query('SELECT server_id, identifier FROM servers');
    const [playerRows] = await client.database_connection.query('SELECT display_name, server FROM players WHERE online = 1');

    servers = {};
    serverNames = [];

    for (const row of serverRows) {
      const serverPlayers = playerRows
        .filter(p => String(p.server) === String(row.server_id))
        .map(p => p.display_name);
      servers[row.identifier] = serverPlayers;
      serverNames.push(row.identifier);
    }

    if (serverNames.length === 0) {
      return interaction.reply({ content: '❌ No servers or players found.', ephemeral: true });
    }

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
        options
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

        collector.on('collect', async nav => {
          let newIndex = index;
          if (nav.customId === 'prev_server') newIndex = Math.max(index - 1, 0);
          if (nav.customId === 'next_server') newIndex = Math.min(index + 1, serverNames.length - 1);
          const newEmbed = getEmbed(newIndex);
          const newRow = {
            type: 1,
            components: [
              {
                type: 2,
                style: 1,
                custom_id: 'prev_server',
                label: '⬅️ Previous',
                disabled: newIndex <= 0
              },
              {
                type: 2,
                style: 1,
                custom_id: 'next_server',
                label: '➡️ Next',
                disabled: newIndex >= serverNames.length - 1
              }
            ]
          };
          await nav.update({ embeds: [newEmbed], components: [newRow], ephemeral: true });
        });
      }
    });
  }
};