const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('spawn')
    .setDescription('Spawn an entity at a specified location')
    .addStringOption(option =>
      option.setName('entity')
        .setDescription('Entity to spawn')
        .setRequired(true)),

  async execute(interaction, client) {
    const userId = interaction.user.id;

    // Check player linkage
    const [playerRows] = await client.database_connection.query(
      'SELECT * FROM players WHERE discord_id = ?',
      [userId]
    );
    if (!playerRows.length) {
      return interaction.reply({ content: '⚠️ You must be linked to use this command.', ephemeral: true });
    }
    const player = playerRows[0];

    // Fetch shop entities with price > 0
    const [entities] = await client.database_connection.query(
      'SELECT * FROM entities WHERE price > 0'
    );

    const pageSize = 5;
    let currentPage = 0;

    // Modified: Return both embed and paged items
    function getPageEmbed(page) {
      const start = page * pageSize;
      const items = entities.slice(start, start + pageSize);
      const desc = items.map((e) =>
        `**${e['Entity Name']}**\n\`${e['entity (use this!)']}\` — 💰 ${e.price} Dumz Dollars`
      ).join('\n\n');
      const embed = new EmbedBuilder()
        .setTitle('🛒 Entity Shop')
        .setDescription(desc || 'No items.')
        .setFooter({ text: `Page ${page + 1}/${Math.ceil(entities.length / pageSize)}` })
        .setColor(0x00bfff);
      return { embed, items };
    }

    // Helper: Generate buy buttons for each entity on this page
    function getButtonsForItems(items) {
      const row = new ActionRowBuilder();
      items.forEach(item => {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`buy_${item['entity (use this!)']}`)
            .setLabel(`Buy ${item['Entity Name']}`)
            .setStyle(ButtonStyle.Primary)
        );
      });
      return row;
    }

    // Initial reply with dynamic buy buttons and nav buttons
    const { embed, items } = getPageEmbed(currentPage);
    await interaction.reply({
      embeds: [embed],
      components: [
        getButtonsForItems(items),
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('prev_page').setLabel('⬅️').setStyle(ButtonStyle.Secondary).setDisabled(true),
          new ButtonBuilder().setCustomId('next_page').setLabel('➡️').setStyle(ButtonStyle.Secondary).setDisabled(entities.length <= pageSize)
        )
      ],
      ephemeral: true
    });

    const collector = interaction.channel.createMessageComponentCollector({
      filter: i => i.user.id === userId,
      time: 60000
    });

    collector.on('collect', async i => {
      // Handle buy button clicks
      if (i.customId.startsWith('buy_')) {
        const entityKey = i.customId.replace('buy_', '');
        const entity = entities.find(e => e['entity (use this!)'] === entityKey);
        if (!entity) return;

        const modal = new ModalBuilder()
          .setCustomId(`confirm_${entityKey}`)
          .setTitle(`Buy ${entity['Entity Name']}`)
          .addComponents(
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('position')
                .setLabel('Spawn Position (x,y,z) - optional')
                .setStyle(TextInputStyle.Short)
                .setRequired(false)
            )
          );

        await i.showModal(modal);
        return;
      }

      // Handle pagination
      await i.deferUpdate();
      if (i.customId === 'prev_page') currentPage--;
      if (i.customId === 'next_page') currentPage++;
      const { embed: newEmbed, items: newItems } = getPageEmbed(currentPage);
      await interaction.editReply({
        embeds: [newEmbed],
        components: [
          getButtonsForItems(newItems),
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('prev_page').setLabel('⬅️').setStyle(ButtonStyle.Secondary).setDisabled(currentPage === 0),
            new ButtonBuilder().setCustomId('next_page').setLabel('➡️').setStyle(ButtonStyle.Secondary).setDisabled((currentPage + 1) * pageSize >= entities.length)
          )
        ]
      });
    });

    client.on('interactionCreate', async modal => {
      if (!modal.isModalSubmit()) return;
      if (!modal.customId.startsWith('confirm_')) return;

      const entityKey = modal.customId.replace('confirm_', '');
      const entity = entities.find(e => e['entity (use this!)'] === entityKey);
      if (!entity) return;

      const position = modal.fields.getTextInputValue('position') || '0,0,0';
      const coords = position.split(',').map(n => parseFloat(n.trim()));
      if (coords.length !== 3 || coords.some(isNaN)) {
        return await modal.reply({ content: '❌ Invalid position format. Use x,y,z', ephemeral: true });
      }

      const userId = modal.user.id;
      const [playerRows] = await client.database_connection.query(
        'SELECT * FROM players WHERE discord_id = ?',
        [userId]
      );
      if (!playerRows.length) {
        return modal.reply({ content: '⚠️ You must be linked to use this command.', ephemeral: true });
      }
      const player = playerRows[0];

      if (player.currency < entity.price) {
        return await modal.reply({ content: `❌ You need ${entity.price} Dumz Dollars to buy this. You have ${player.currency}.`, ephemeral: true });
      }

      await client.database_connection.query(
        'UPDATE players SET currency = currency - ? WHERE id = ?',
        [entity.price, player.id]
      );

      const command = `entity.spawn ${entity['entity (use this!)']} ${coords.join(' ')}`;
      try {
        await client.rce.servers.command(player.server, command);
        await modal.reply({ content: `✅ Spawned ${entity['entity (use this!)']} at ${coords.join(', ')} for ${entity.price} Dumz Dollars.`, ephemeral: true });

        // Fetch entity log channel
        const [serverRows] = await client.database_connection.query(
          'SELECT entities_channel_id FROM servers WHERE server_id = ? LIMIT 1',
          [player.server]
        );

        const logChannelId = serverRows?.[0]?.entities_channel_id;
        const logChannel = client.channels.cache.get(logChannelId);
        if (logChannel) {
          const logEmbed = new EmbedBuilder()
            .setTitle('📦 Entity Purchased')
            .setDescription(`${modal.user.tag} bought **${entity['Entity Name']}** for 💰 ${entity.price} Dumz Dollars.`)
            .addFields({ name: 'Spawned At', value: coords.join(', '), inline: true })
            .setColor(0x32cd32)
            .setTimestamp();
          logChannel.send({ embeds: [logEmbed] });
        }
      } catch (err) {
        console.error('[ENTITYSHOP SPAWN ERROR]', err);
        await modal.reply({ content: '❌ Failed to send spawn command.', ephemeral: true });
      }
    });
  }
};