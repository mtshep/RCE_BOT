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
    .setName('spawnentity2')
    .setDescription('Begin spawning an entity'),

  async execute(interaction, client) {
    const userId = interaction.user.id;

    // Check player linkage
    try {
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
    } catch (error) {
      console.error('[ERROR] Error in /spawnentity command:', error);
      return interaction.reply({ content: '❌ An error occurred while processing your request.', ephemeral: true });
    }
  }
};

module.exports.registerInteractionListeners = function(client) {
  client.on('interactionCreate', async i => {
    try {
      if (!i.isStringSelectMenu() && !i.isButton() && !i.isModalSubmit()) return;

      console.log(`[DEBUG] Interaction received: ${i.customId}`);
      console.log(`[DEBUG] Interaction type: ${i.type}`);

      if (i.isStringSelectMenu() && i.customId === 'select_entity_category') {
        // Category selected, show entities dropdown
        let selectedCat = i.values[0];
        console.log(`[DEBUG] Raw category selected: ${selectedCat}`);
        selectedCat = selectedCat.trim();
        console.log(`[DEBUG] Trimmed category selected: ${selectedCat}`);

        await i.deferReply({ ephemeral: true });

        const [entities] = await client.database_connection.query(
          'SELECT `Entity Name`, consalename FROM entities WHERE price > 0 AND TRIM(cat) = ?',
          [selectedCat]
        );

        console.log(`[DEBUG] Number of entities found for category '${selectedCat}': ${entities.length}`);

        if (!entities.length) {
          return i.editReply({ content: '❌ No entities found in this category.', components: [] });
        }

        const entityOptions = entities.map(e => ({
          label: e['Entity Name'].slice(0, 100),
          value: e['consalename']
        })).slice(0, 25);

        const entitySelectRow = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId('select_entity_name')
            .setPlaceholder(`Select an entity from ${selectedCat}`)
            .addOptions(entityOptions)
        );

        await i.editReply({
          content: `🎯 Choose an entity from **${selectedCat}**:`,
          components: [entitySelectRow]
        });
      }

      else if (i.isStringSelectMenu() && i.customId === 'select_entity_name') {
        // Entity selected, show confirm button
        const selectedConsalename = i.values[0];
        console.log(`[DEBUG] Entity selected: ${selectedConsalename}`);

        await i.deferReply({ ephemeral: true });

        const [entityRows] = await client.database_connection.query(
          'SELECT * FROM entities WHERE consalename = ? LIMIT 1',
          [selectedConsalename]
        );
        const entity = entityRows[0];

        if (!entity) {
          return i.editReply({ content: '❌ Entity not found.', components: [] });
        }

        const confirmRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`confirm_spawn_${entity.consalename}`)
            .setLabel(`Buy & Set Location (${entity.price}💰)`)
            .setStyle(ButtonStyle.Success)
        );

        await i.editReply({
          content: `Confirm purchase of **${entity['Entity Name']}** for ${entity.price}💰?`,
          components: [confirmRow]
        });
      }

      else if (i.isButton() && i.customId.startsWith('confirm_spawn_')) {
        // Confirm button clicked, show modal for position input
        const consalename = i.customId.replace('confirm_spawn_', '');
        console.log(`[DEBUG] Confirm spawn clicked for entity: ${consalename}`);

        const [entityRows] = await client.database_connection.query(
          'SELECT * FROM entities WHERE consalename = ? LIMIT 1',
          [consalename]
        );
        const entity = entityRows[0];

        if (!entity) {
          return i.reply({ content: '❌ Entity not found.', ephemeral: true });
        }

        // Re-check player and currency
        const userId = i.user.id;
        const [playerRows] = await client.database_connection.query(
          'SELECT * FROM players WHERE discord_id = ?',
          [userId]
        );
        if (!playerRows.length) {
          return i.reply({ content: '⚠️ You must be linked to use this command.', ephemeral: true });
        }
        const player = playerRows[0];

        if (player.currency < entity.price) {
          return i.reply({ content: `❌ You do not have enough currency to buy **${entity['Entity Name']}**.`, ephemeral: true });
        }

        // Show modal for position input
        const modal = new ModalBuilder()
          .setCustomId(`spawn_location_${entity.consalename}`)
          .setTitle(`Set spawn location for ${entity['Entity Name']}`);

        const positionInput = new TextInputBuilder()
          .setCustomId('position')
          .setLabel('Enter position (x,y,z)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('0,0,0')
          .setRequired(true);

        const firstActionRow = new ActionRowBuilder().addComponents(positionInput);
        modal.addComponents(firstActionRow);

        await i.showModal(modal);
      }

      else if (i.isModalSubmit() && i.customId.startsWith('spawn_location_')) {
        // Modal submitted, validate and spawn entity
        const consalename = i.customId.replace('spawn_location_', '');
        console.log(`[DEBUG] Modal submitted for entity: ${consalename}`);

        const [entityRows] = await client.database_connection.query(
          'SELECT * FROM entities WHERE consalename = ? LIMIT 1',
          [consalename]
        );
        const entity = entityRows[0];

        if (!entity) {
          return i.reply({ content: '❌ Entity not found.', ephemeral: true });
        }

        const userId = i.user.id;
        const [playerRows] = await client.database_connection.query(
          'SELECT * FROM players WHERE discord_id = ?',
          [userId]
        );
        if (!playerRows.length) {
          return i.reply({ content: '⚠️ You must be linked to use this command.', ephemeral: true });
        }
        const player = playerRows[0];

        if (player.currency < entity.price) {
          return i.reply({ content: `❌ You do not have enough currency to buy **${entity['Entity Name']}**.`, ephemeral: true });
        }

        const pos = i.fields.getTextInputValue('position');
        const coords = pos.split(',').map(n => parseFloat(n.trim()));
        console.log(`[DEBUG] Coordinates entered:`, coords);

        if (coords.length !== 3 || coords.some(isNaN)) {
          return i.reply({ content: '❌ Invalid position. Use format: x,y,z', ephemeral: true });
        }

        // Deduct currency
        await client.database_connection.query(
          'UPDATE players SET currency = currency - ? WHERE id = ?',
          [entity.price, player.id]
        );

        // Spawn command
        const command = `entity.spawn ${entity.consalename} ${coords.join(' ')}`;
        await client.rce.servers.command(player.server, command);

        await i.reply({
          content: `✅ Spawned **${entity['Entity Name']}** at ${coords.join(', ')} for ${entity.price}💰`,
          ephemeral: true
        });
      }

    } catch (err) {
      console.error(`[ERROR] Unhandled error in interactionCreate:`, err);
      if (!i.replied && !i.deferred) {
        await i.reply({ content: '❌ An unexpected error occurred.', ephemeral: true });
      }
    }
  });
};