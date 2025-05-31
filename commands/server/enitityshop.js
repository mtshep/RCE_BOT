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

    const [entities] = await client.database_connection.query(
      'SELECT * FROM entities WHERE price > 0 LIMIT 25'
    );

    const options = entities.map(e => ({
      label: e['Entity Name'],
      description: `${e['entity (use this!)']} — ${e.price}💰`,
      value: e['entity (use this!)']
    }));

    const row = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('spawn_select_entity')
        .setPlaceholder('Choose an entity to spawn')
        .addOptions(options)
    );

    await interaction.reply({ content: '🛠️ Select an entity to spawn:', components: [row], ephemeral: true });
  }
};

module.exports.registerInteractionListeners = function(client) {
  client.on('interactionCreate', async i => {
    if (i.isStringSelectMenu()) {
      if (i.customId !== 'spawn_select_entity') return;

      const selected = i.values[0];
      const [entityRows] = await client.database_connection.query('SELECT * FROM entities WHERE `entity (use this!)` = ? LIMIT 1', [selected]);
      const entity = entityRows?.[0];
      if (!entity) return i.reply({ content: '❌ Entity not found.', ephemeral: true });

      const confirmRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`confirm_spawn_${entity['entity (use this!)']}`).setLabel('Buy & Set Location').setStyle(ButtonStyle.Success)
      );
      await i.reply({ content: `Confirm purchase of **${entity['Entity Name']}** for ${entity.price}💰?`, components: [confirmRow], ephemeral: true });
      return;
    }

    if (i.isButton()) {
      if (!i.customId.startsWith('confirm_spawn_')) return;

      const entityKey = i.customId.replace('confirm_spawn_', '');
      const [entityRows] = await client.database_connection.query('SELECT * FROM entities WHERE `entity (use this!)` = ? LIMIT 1', [entityKey]);
      const entity = entityRows?.[0];
      if (!entity) return;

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
    }

    if (i.isModalSubmit()) {
      // Handle second modal submission: spawn location
      if (i.customId.startsWith('spawn_location_')) {
        const entityKey = i.customId.replace('spawn_location_', '');
        const [entityRows] = await client.database_connection.query('SELECT * FROM entities WHERE `entity (use this!)` = ? LIMIT 1', [entityKey]);
        const entity = entityRows?.[0];
        if (!entity) return;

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

        await client.database_connection.query('UPDATE players SET currency = currency - ? WHERE id = ?', [entity.price, player.id]);
        const command = `entity.spawn ${entity['entity (use this!)']} ${coords.join(' ')}`;
        await client.rce.servers.command(player.server, command);

        const [serverRows] = await client.database_connection.query('SELECT entities_channel_id FROM servers WHERE server_id = ? LIMIT 1', [player.server]);
        const logChannelId = serverRows?.[0]?.entities_channel_id;
        const logChannel = client.channels.cache.get(logChannelId);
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
      }
    }
  });
};