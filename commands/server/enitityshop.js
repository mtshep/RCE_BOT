const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  StringSelectMenuBuilder
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('spawnentity')
    .setDescription('Begin spawning an entity'),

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

    const [cats] = await client.database_connection.query('SELECT DISTINCT cat FROM entities WHERE price > 0');
    const catOptions = cats.map(c => ({
      label: c.cat.slice(0, 100),
      value: c.cat
    })).slice(0, 25); // Ensure no more than 25 options

    if (catOptions.length === 0) {
      return interaction.reply({ content: '❌ No categories available.', ephemeral: true });
    }

    const catSelect = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('select_entity_category')
        .setPlaceholder('Select a category')
        .addOptions(catOptions)
    );

    await interaction.reply({ content: '📦 Select a category to browse entities:', components: [catSelect], ephemeral: true });
  }
};

module.exports.registerInteractionListeners = function(client) {
  client.on('interactionCreate', async i => {
    // CATEGORY SELECT LOGIC
    if (i.isStringSelectMenu() && i.customId === 'select_entity_category') {
      let selectedCat = i.values && i.values.length > 0 ? i.values[0] : undefined;
      // Move console.log below assignment
      console.log(`[Interaction] User ${i.user.tag} selected category: ${selectedCat}`);
      await i.deferReply({ ephemeral: true });

      // Guard if no category selected
      if (!selectedCat) {
        return i.editReply({ content: '❌ No category selected.', components: [] });
      }
      try {
        const [entities] = await client.database_connection.query(
          'SELECT DISTINCT `Entity Name`, consalename FROM entities WHERE price > 0 AND cat = ?',
          [selectedCat]
        );

        console.log(`[Database] Fetched entities for category ${selectedCat}:`, entities);

        if (!entities || !entities.length) {
          console.warn(`[Warning] No entities found in category: ${selectedCat}`);
          return i.editReply({ content: '❌ No entities found in this category.', components: [] });
        }

        // Safely map entity names and consalenames
        const entityOptions = entities
          .filter(e => e && e['Entity Name'] && e['consalename'])
          .slice(0, 25)
          .map(e => ({
            label: String(e['Entity Name']).slice(0, 100),
            value: String(e['consalename'])
          }));

        if (entityOptions.length === 0) {
          return i.editReply({ content: '❌ No entities available in this category.', components: [] });
        }

        const entitySelectRow = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`select_entity_name_${selectedCat}`)
            .setPlaceholder(`Select an entity from ${selectedCat}`)
            .addOptions(entityOptions)
        );

        const backRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('back_to_entity_categories')
            .setLabel('🔙 Back to Categories')
            .setStyle(ButtonStyle.Secondary)
        );

        await i.editReply({
          content: `🎯 Choose an entity from **${selectedCat}**:`,
          components: [entitySelectRow, backRow]
        });
        return;
      } catch (err) {
        console.error('Error fetching entities:', err);
        return i.editReply({ content: '❌ Failed to fetch entities. Please try again later.', components: [] });
      }
    }

    // ENTITY NAME SELECT LOGIC
    if (i.isStringSelectMenu() && i.customId.startsWith('select_entity_name_')) {
      // The customId is select_entity_name_{category}
      let selectedConsalename = i.values && i.values.length > 0 ? i.values[0] : undefined;
      // Validate presence of consalename
      if (!selectedConsalename) {
        return i.reply({ content: '❌ No entity selected.', ephemeral: true });
      }
      try {
        const [entityRows] = await client.database_connection.query(
          'SELECT * FROM entities WHERE `consalename` = ? LIMIT 1',
          [selectedConsalename]
        );
        const entity = entityRows?.[0];
        if (!entity) return i.reply({ content: '❌ Entity not found.', ephemeral: true });

        const confirmRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`confirm_spawn_${entity['consalename']}`).setLabel('Buy & Set Location').setStyle(ButtonStyle.Success)
        );
        await i.reply({ content: `Confirm purchase of **${entity['Entity Name']}** for ${entity.price}💰?`, components: [confirmRow], ephemeral: true });
        return;
      } catch (err) {
        console.error('Error fetching entity for confirmation:', err);
        return i.reply({ content: '❌ Failed to fetch entity. Please try again later.', ephemeral: true });
      }
    }

    // --- BUTTON LOGIC (Back, Pagination, Confirm) ---
    if (i.isButton()) {
      // --- Back to category button
      if (i.customId === 'back_to_entity_categories') {
        try {
          const [cats] = await client.database_connection.query('SELECT DISTINCT cat FROM entities WHERE price > 0');
          const catOptions = cats.map(c => ({
            label: c.cat.slice(0, 100),
            value: c.cat
          })).slice(0, 25); // Ensure no more than 25 options

          if (catOptions.length === 0) {
            return i.reply({ content: '❌ No categories available.', ephemeral: true });
          }

          const catSelect = new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
              .setCustomId('select_entity_category')
              .setPlaceholder('Select a category')
              .addOptions(catOptions)
          );

          await i.update({ content: '📦 Select a category to browse entities:', components: [catSelect] });
          return;
        } catch (err) {
          console.error('Error fetching categories:', err);
          return i.reply({ content: '❌ Failed to fetch categories. Please try again later.', ephemeral: true });
        }
      }
      if (i.customId === 'prev_entity_page' || i.customId === 'next_entity_page') {
        try {
          // Find the current page from the select menu's customId in the message
          const selectMenu = i.message.components[0]?.components?.find(c => c.customId && c.customId.startsWith('spawn_select_entity_'));
          if (!selectMenu) return;
          const pageMatch = selectMenu.customId.match(/^spawn_select_entity_(\d+)$/);
          if (!pageMatch) return;
          let page = parseInt(pageMatch[1], 10);
          // Get all entities again (in-memory cache recommended for production)
          const [entities] = await client.database_connection.query('SELECT * FROM entities WHERE price > 0');
          const pageSize = 25;
          const totalPages = Math.ceil(entities.length / pageSize);
          if (i.customId === 'prev_entity_page') page = Math.max(0, page - 1);
          else if (i.customId === 'next_entity_page') page = Math.min(totalPages - 1, page + 1);
          const getOptions = (page) => {
            const start = page * pageSize;
            const slicedEntities = entities.slice(start, start + pageSize);
            return slicedEntities
              .filter(e => e && e['Entity Name'] && e['consalename'])
              .map(e => ({
                label: String(e['Entity Name']).slice(0, 100),
                description: `${e['consalename']} — ${e.price}💰`.slice(0, 100),
                value: String(e['consalename'])
              })).slice(0, 25); // Ensure no more than 25 options
          };
          const selectRow = new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
              .setCustomId(`spawn_select_entity_${page}`)
              .setPlaceholder(`Select an entity (Page ${page + 1}/${totalPages})`)
              .addOptions(getOptions(page))
          );
          const navRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('prev_entity_page').setLabel('⬅️ Prev').setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
            new ButtonBuilder().setCustomId('next_entity_page').setLabel('Next ➡️').setStyle(ButtonStyle.Secondary).setDisabled(totalPages <= 1 || page === totalPages - 1)
          );
          await i.update({ components: [selectRow, navRow] });
          return;
        } catch (err) {
          console.error('Error paginating entities:', err);
          return i.reply({ content: '❌ Failed to paginate entities.', ephemeral: true });
        }
      }
      // --- Confirm entity selection
      if (!i.customId.startsWith('confirm_spawn_')) return;

      const entityKey = i.customId.replace('confirm_spawn_', '');
      try {
        const [entityRows] = await client.database_connection.query('SELECT * FROM entities WHERE `consalename` = ? LIMIT 1', [entityKey]);
        const entity = entityRows?.[0];
        if (!entity) return i.reply({ content: '❌ Entity not found.', ephemeral: true });

        const coordModal = new ModalBuilder()
          .setCustomId(`spawn_location_${entityKey}`)
          .setTitle(`Spawn Location for ${entity['Entity Name']}`)
          .addComponents(
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('position')
                .setLabel('Enter spawn position (x,y,z) or leave blank')
                .setStyle(TextInputStyle.Short)
                .setRequired(false)
            )
          );

        await i.showModal(coordModal);
        return;
      } catch (err) {
        console.error('Error preparing spawn modal:', err);
        return i.reply({ content: '❌ Failed to prepare spawn location modal.', ephemeral: true });
      }
    }

    // --- MODAL SUBMISSION LOGIC (Location) ---
    if (i.isModalSubmit()) {
      // Handle second modal submission: spawn location
      if (i.customId.startsWith('spawn_location_')) {
        const entityKey = i.customId.replace('spawn_location_', '');
        try {
          const [entityRows] = await client.database_connection.query('SELECT * FROM entities WHERE `consalename` = ? LIMIT 1', [entityKey]);
          const entity = entityRows?.[0];
          if (!entity) return i.reply({ content: '❌ Entity not found.', ephemeral: true });

          const [playerRows] = await client.database_connection.query('SELECT * FROM players WHERE discord_id = ?', [i.user.id]);
          const player = playerRows?.[0];
          if (!player) return i.reply({ content: '⚠️ You must be linked to use this command.', ephemeral: true });
          if (player.currency < entity.price) {
            return i.reply({ content: `❌ You need ${entity.price}💰. You only have ${player.currency}.`, ephemeral: true });
          }

          const pos = i.fields.getTextInputValue('position') || '0,0,0';
          const coords = pos.split(',').map(n => parseFloat(n.trim()));
          if (coords.length !== 3 || coords.some(isNaN)) {
            return i.reply({ content: '❌ Invalid position. Use format: x,y,z', ephemeral: true });
          }

          // Deduct currency and execute command
          await client.database_connection.query('UPDATE players SET currency = currency - ? WHERE id = ?', [entity.price, player.id]);
          const command = `entity.spawn ${entity['consalename']} ${coords.join(' ')}`;
          await client.rce.servers.command(player.server, command);

          // Log to server entity channel if available
          const [serverRows] = await client.database_connection.query('SELECT entities_channel_id FROM servers WHERE server_id = ? LIMIT 1', [player.server]);
          const logChannelId = serverRows?.[0]?.entities_channel_id;
          const logChannel = logChannelId ? client.channels.cache.get(logChannelId) : null;
          if (logChannel) {
            const logEmbed = new EmbedBuilder()
              .setTitle('📦 Entity Purchased')
              .setDescription(`${i.user.tag} spawned **${entity['Entity Name']}**`)
              .addFields({ name: 'Location', value: coords.join(', '), inline: true })
              .setColor(0x32cd32).setTimestamp();
            logChannel.send({ embeds: [logEmbed] });
          }

          await i.reply({ content: `✅ Spawned **${entity['Entity Name']}** at ${coords.join(', ')} for ${entity.price}💰`, ephemeral: true });
          return;
        } catch (err) {
          console.error('Error handling spawn location modal submit:', err);
          return i.reply({ content: '❌ Failed to spawn entity. Please try again later.', ephemeral: true });
        }
      }
    }
  });
};