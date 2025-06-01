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
    try {
      console.log(`[DEBUG] Interaction received: ${i.customId}`);
      console.log(`[DEBUG] Interaction type: ${i.type}`);

      // CATEGORY SELECT LOGIC
      if (i.isStringSelectMenu() && i.customId === 'select_entity_category') {
        console.log(`[DEBUG] Category selected: ${i.values[0]}`);
        await i.deferReply({ ephemeral: true });

        const selectedCat = i.values[0];
        const [entities] = await client.database_connection.query(
          'SELECT DISTINCT `Entity Name`, consalename FROM entities WHERE price > 0 AND cat = ?',
          [selectedCat]
        );
        console.log(`[DEBUG] Entities fetched for category ${selectedCat}:`, entities);

        if (!entities.length) {
          return i.editReply({ content: '❌ No entities found in this category.', components: [] });
        }

        const entityOptions = entities.map(e => ({
          label: e['Entity Name'].slice(0, 100),
          value: e['consalename']
        })).slice(0, 25);

        const entitySelectRow = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`select_entity_name_${selectedCat}`)
            .setPlaceholder(`Select an entity from ${selectedCat}`)
            .addOptions(entityOptions)
        );

        await i.editReply({
          content: `🎯 Choose an entity from **${selectedCat}**:`,
          components: [entitySelectRow]
        });
      }

      // ENTITY NAME SELECT LOGIC
      if (i.isStringSelectMenu() && i.customId.startsWith('select_entity_name_')) {
        const selectedConsalename = i.values[0];
        console.log(`[DEBUG] Entity selected: ${selectedConsalename}`);

        const [entityRows] = await client.database_connection.query(
          'SELECT * FROM entities WHERE `consalename` = ? LIMIT 1',
          [selectedConsalename]
        );
        const entity = entityRows[0];
        console.log(`[DEBUG] Entity details fetched:`, entity);

        if (!entity) {
          return i.update({ content: '❌ Entity not found.', components: [] });
        }

        const confirmRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`confirm_spawn_${entity['consalename']}`)
            .setLabel('Buy & Set Location')
            .setStyle(ButtonStyle.Success)
        );

        await i.update({
          content: `Confirm purchase of **${entity['Entity Name']}** for ${entity.price}💰?`,
          components: [confirmRow]
        });
      }

      // MODAL SUBMISSION LOGIC
      if (i.isModalSubmit() && i.customId.startsWith('spawn_location_')) {
        const entityKey = i.customId.replace('spawn_location_', '');
        console.log(`[DEBUG] Modal submitted for entity: ${entityKey}`);

        const [entityRows] = await client.database_connection.query(
          'SELECT * FROM entities WHERE `consalename` = ? LIMIT 1',
          [entityKey]
        );
        const entity = entityRows[0];
        console.log(`[DEBUG] Entity details fetched for modal:`, entity);

        if (!entity) {
          return i.update({ content: '❌ Entity not found.', components: [] });
        }

        const pos = i.fields.getTextInputValue('position') || '0,0,0';
        const coords = pos.split(',').map(n => parseFloat(n.trim()));
        console.log(`[DEBUG] Coordinates entered:`, coords);

        if (coords.length !== 3 || coords.some(isNaN)) {
          return i.update({ content: '❌ Invalid position. Use format: x,y,z', components: [] });
        }

        await client.database_connection.query(
          'UPDATE players SET currency = currency - ? WHERE id = ?',
          [entity.price, player.id]
        );
        const command = `entity.spawn ${entity['consalename']} ${coords.join(' ')}`;
        await client.rce.servers.command(player.server, command);

        await i.update({
          content: `✅ Spawned **${entity['Entity Name']}** at ${coords.join(', ')} for ${entity.price}💰`,
          components: []
        });
      }
    } catch (err) {
      console.error(`[ERROR] Unhandled error in interactionCreate:`, err);
      if (!i.replied) {
        await i.reply({ content: '❌ An unexpected error occurred.', ephemeral: true });
      }
    }
  });
};