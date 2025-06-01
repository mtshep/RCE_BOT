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

    try {
      const [playerRows] = await client.database_connection.query(
        'SELECT * FROM players WHERE discord_id = ?',
        [userId]
      );
      if (!playerRows.length) {
        return interaction.reply({ content: '⚠️ You must be linked to use this command.', ephemeral: true });
      }

      // Send persistent button to open the spawn entity menu
      const openMenuButton = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('open_spawnentity_menu')
          .setLabel('Open Entity Spawn Menu')
          .setStyle(ButtonStyle.Primary)
      );

      await interaction.reply({
        content: '📦 Click the button below to open the entity spawn menu.',
        components: [openMenuButton],
        ephemeral: true
      });
    } catch (error) {
      console.error('[ERROR] Error in /spawnentity2 command:', error);
      return interaction.reply({ content: '❌ An error occurred while processing your request.', ephemeral: true });
    }
  }
};

module.exports.registerInteractionListeners = function(client) {
  client.on('interactionCreate', async i => {
    try {
      if (!i.isButton() && !i.isStringSelectMenu() && !i.isModalSubmit()) return;

      console.log(`[INFO] Interaction from user ${i.user.tag} (${i.user.id}) in channel ${i.channelId}`);

      const userId = i.user.id;

      // Verify player linkage for all interactions except initial button press
      if (i.customId !== 'open_spawnentity_menu') {
        const [playerRows] = await client.database_connection.query(
          'SELECT * FROM players WHERE discord_id = ?',
          [userId]
        );
        if (!playerRows.length) {
          if (i.replied || i.deferred) {
            await i.editReply({ content: '⚠️ You must be linked to use this command.', components: [], ephemeral: true });
          } else {
            await i.reply({ content: '⚠️ You must be linked to use this command.', ephemeral: true });
          }
          return;
        }
      }

      if (i.isButton() && i.customId === 'open_spawnentity_menu') {
        console.log(`[INFO] User ${i.user.tag} (${i.user.id}) clicked open_spawnentity_menu button.`);
        const [servers] = await client.database_connection.query('SELECT DISTINCT server_id FROM servers');

        const serverOptions = servers
          .filter(s => typeof s.server_id === 'string' || typeof s.server_id === 'number')
          .map(s => ({
            label: String(s.server_id),
            value: String(s.server_id)
          }));

        if (serverOptions.length === 0) {
          return i.reply({ content: '❌ No servers available to select.', ephemeral: true });
        }

        const serverSelect = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId('select_server_for_spawn')
            .setPlaceholder('Select a server to spawn on')
            .addOptions(serverOptions)
        );

        return i.reply({
          content: '🌐 Please select a server before continuing:',
          components: [serverSelect],
          ephemeral: true
        });
      }

      else if (i.isStringSelectMenu() && i.customId === 'select_server_for_spawn') {
        const selectedServerIdentifier = i.values[0];

        let cats;
        try {
          [cats] = await client.database_connection.query(
            'SELECT DISTINCT cat FROM entities WHERE price > 0'
          );
        } catch (err) {
          console.error('[ERROR] Failed to load entity categories:', err);
          return i.update({ content: '❌ Failed to load categories. Please try again later.', components: [], ephemeral: true });
        }

        const catOptions = cats.map(c => ({
          label: c.cat.slice(0, 100),
          value: `${selectedServerIdentifier}__${c.cat}`
        })).slice(0, 25);

        if (catOptions.length === 0) {
          return i.update({ content: '❌ No categories available.', components: [], ephemeral: true });
        }

        const catSelect = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId('select_entity_category')
            .setPlaceholder('Select a category')
            .addOptions(catOptions)
        );

        return i.update({
          content: `📦 Select a category for **${selectedServerIdentifier}**:`,
          components: [catSelect],
          ephemeral: true
        });
      }

      else if (i.isStringSelectMenu() && i.customId === 'select_entity_category') {
        const [selectedServerIdentifier, selectedCat] = i.values[0].split('__');

        const [entities] = await client.database_connection.query(
          'SELECT `Entity Name`, consalename FROM entities WHERE price > 0 AND TRIM(cat) = ?',
          [selectedCat]
        );

        if (!entities.length) {
          return i.update({ content: '❌ No entities found in this category.', components: [], ephemeral: true });
        }

        const entityOptions = entities.map(e => ({
          label: e['Entity Name'].slice(0, 100),
          value: e['consalename']
        })).slice(0, 25);

        const entitySelectRow = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`select_entity_name__${selectedServerIdentifier}`)
            .setPlaceholder(`Select an entity from ${selectedCat}`)
            .addOptions(entityOptions)
        );

        await i.update({
          content: `🎯 Choose an entity from **${selectedCat}**:`,
          components: [entitySelectRow],
          ephemeral: true
        });
      }

      else if (i.isStringSelectMenu() && i.customId.startsWith('select_entity_name__')) {
        const [_, selectedServerIdentifier] = i.customId.split('__');
        const selectedConsalename = i.values[0];

        const [entityRows] = await client.database_connection.query(
          'SELECT * FROM entities WHERE consalename = ? LIMIT 1',
          [selectedConsalename]
        );
        const entity = entityRows[0];

        if (!entity) {
          return i.update({ content: '❌ Entity not found.', components: [], ephemeral: true });
        }

        // Query all servers, not just player-specific
        const [servers] = await client.database_connection.query(
          'SELECT * FROM servers'
        );

        if (!servers.length) {
          return i.update({ content: '❌ No servers linked to your account. Please link a server first.', components: [], ephemeral: true });
        }

        const serverOptions = servers
          .filter(s => typeof s.name === 'string' && s.server_id != null)
          .map(s => ({
            label: s.name,
            value: String(s.server_id)
          }));

        if (serverOptions.length === 0) {
          return i.update({
            content: '❌ No servers available to select.',
            components: [],
            ephemeral: true
          });
        }

        const serverSelectRow = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`select_spawn_server_${entity.consalename}__${selectedServerIdentifier}`)
            .setPlaceholder('Select a server to spawn entity on')
            .addOptions(serverOptions)
        );

        await i.update({
          content: `Select a server to spawn **${entity['Entity Name']}** on:`,
          components: [serverSelectRow],
          ephemeral: true
        });
      }

      else if (i.isStringSelectMenu() && i.customId.startsWith('select_spawn_server_')) {
        const parts = i.customId.split('_');
        const consalenameAndServer = parts.slice(3).join('_'); // may contain __
        const [consalename, selectedServerIdentifier] = consalenameAndServer.split('__');
        const selectedServerIdentifierFromValues = i.values[0];

        const [entityRows] = await client.database_connection.query(
          'SELECT * FROM entities WHERE consalename = ? LIMIT 1',
          [consalename]
        );
        const entity = entityRows[0];

        if (!entity) {
          return i.update({ content: '❌ Entity not found.', components: [], ephemeral: true });
        }

        const confirmRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`confirm_spawn_${entity.consalename}__${selectedServerIdentifierFromValues}`)
            .setLabel(`Buy & Set Location (${entity.price}💰)`)
            .setStyle(ButtonStyle.Success)
        );

        await i.update({
          content: `Confirm purchase of **${entity['Entity Name']}** for ${entity.price}💰 on server **${selectedServerIdentifierFromValues}**?`,
          components: [confirmRow],
          ephemeral: true
        });
      }

      else if (i.isButton() && i.customId.startsWith('confirm_spawn_')) {
        // customId format: confirm_spawn_{consalename}__{serverIdentifier}
        const parts = i.customId.split('_');
        const consalenameAndServer = parts.slice(2).join('_'); // may contain __
        const [consalename, serverIdentifier] = consalenameAndServer.split('__');

        const [entityRows] = await client.database_connection.query(
          'SELECT * FROM entities WHERE consalename = ? LIMIT 1',
          [consalename]
        );
        const entity = entityRows[0];

        if (!entity) {
          return i.reply({ content: '❌ Entity not found.', ephemeral: true });
        }

        const [playerRows] = await client.database_connection.query(
          'SELECT * FROM players WHERE discord_id = ?',
          [userId]
        );
        const player = playerRows[0];

        if (player.currency < entity.price) {
          return i.reply({ content: `❌ You do not have enough currency to buy **${entity['Entity Name']}**.`, ephemeral: true });
        }

        const modal = new ModalBuilder()
          .setCustomId(`spawn_location_${entity.consalename}__${serverIdentifier}`)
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
        // customId format: spawn_location_{consalename}__{serverIdentifier}
        const parts = i.customId.split('_');
        const consalenameAndServer = parts.slice(2).join('_'); // may contain __
        const [consalename, serverIdentifier] = consalenameAndServer.split('__');

        const [entityRows] = await client.database_connection.query(
          'SELECT * FROM entities WHERE consalename = ? LIMIT 1',
          [consalename]
        );
        const entity = entityRows[0];

        if (!entity) {
          return i.reply({ content: '❌ Entity not found.', ephemeral: true });
        }

        const [playerRows] = await client.database_connection.query(
          'SELECT * FROM players WHERE discord_id = ?',
          [userId]
        );
        const player = playerRows[0];

        if (player.currency < entity.price) {
          return i.reply({ content: `❌ You do not have enough currency to buy **${entity['Entity Name']}**.`, ephemeral: true });
        }

        const pos = i.fields.getTextInputValue('position');
        const coords = pos.split(',').map(n => parseFloat(n.trim()));

        if (coords.length !== 3 || coords.some(isNaN)) {
          return i.reply({ content: '❌ Invalid position. Use format: x,y,z', ephemeral: true });
        }

        await client.database_connection.query(
          'UPDATE players SET currency = currency - ? WHERE id = ?',
          [entity.price, player.id]
        );

        const command = `entity.spawn ${entity.consalename} ${coords.join(',')}`;
        console.log(`[INFO] Executing command on server ${serverIdentifier}: ${command}`);

        if (!serverIdentifier) {
          return i.reply({ content: '❌ Server information is missing. Cannot spawn entity.', ephemeral: true });
        }

        try {
          await client.rce.servers.command(serverIdentifier, command);
        } catch (err) {
          console.error(`[ERROR] Failed to execute spawn command:`, err);
          return i.reply({ content: '❌ Failed to spawn entity due to an internal error.', ephemeral: true });
        }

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