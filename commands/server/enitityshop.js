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

    const entityOptions = entities.map((e, i) =>
      `${i + 1}. ${e['Entity Name']} (${e['entity (use this!)']}) — ${e.price}💰`
    ).join('\n');

    const modal = new ModalBuilder()
      .setCustomId('spawn_step1')
      .setTitle('Select Entity to Spawn')
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('entity_id')
            .setLabel('Enter the entity name or number')
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        )
      );

    await interaction.reply({ content: `🛠️ Please choose an entity to spawn:\n${entityOptions}`, ephemeral: true });
    await interaction.showModal(modal);

    client.on('interactionCreate', async modal => {
      if (!modal.isModalSubmit()) return;

      // Handle first modal submission: entity selection
      if (modal.customId === 'spawn_step1') {
        const input = modal.fields.getTextInputValue('entity_id').trim();
        const [entities] = await client.database_connection.query('SELECT * FROM entities WHERE price > 0');
        let entity = entities.find(e =>
          e['entity (use this!)'].toLowerCase() === input.toLowerCase() ||
          e['Entity Name'].toLowerCase() === input.toLowerCase() ||
          (parseInt(input) > 0 && entities[parseInt(input) - 1])
        );
        if (!entity) {
          return modal.reply({ content: '❌ Invalid entity selection.', ephemeral: true });
        }

        const confirmBtn = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`confirm_spawn_${entity['entity (use this!)']}`).setLabel('Buy & Set Location').setStyle(ButtonStyle.Success)
        );
        await modal.reply({ content: `Confirm purchase of **${entity['Entity Name']}** for ${entity.price}💰?`, components: [confirmBtn], ephemeral: true });
        return;
      }

      // Handle second modal submission: spawn location
      if (modal.customId.startsWith('spawn_location_')) {
        const entityKey = modal.customId.replace('spawn_location_', '');
        const [entityRows] = await client.database_connection.query('SELECT * FROM entities WHERE `entity (use this!)` = ? LIMIT 1', [entityKey]);
        const entity = entityRows?.[0];
        if (!entity) return;

        const [playerRows] = await client.database_connection.query('SELECT * FROM players WHERE discord_id = ?', [modal.user.id]);
        const player = playerRows?.[0];
        if (!player) return modal.reply({ content: '⚠️ You must be linked to use this command.', ephemeral: true });
        if (player.currency < entity.price) {
          return modal.reply({ content: `❌ You need ${entity.price}💰. You only have ${player.currency}.`, ephemeral: true });
        }

        const pos = modal.fields.getTextInputValue('position') || '0,0,0';
        const coords = pos.split(',').map(n => parseFloat(n.trim()));
        if (coords.length !== 3 || coords.some(isNaN)) {
          return modal.reply({ content: '❌ Invalid position. Use format: x,y,z', ephemeral: true });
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
            .setDescription(`${modal.user.tag} spawned **${entity['Entity Name']}**`)
            .addFields({ name: 'Location', value: coords.join(', '), inline: true })
            .setColor(0x32cd32).setTimestamp();
          logChannel.send({ embeds: [logEmbed] });
        }

        await modal.reply({ content: `✅ Spawned **${entity['Entity Name']}** at ${coords.join(', ')} for ${entity.price}💰`, ephemeral: true });
        return;
      }
    });

    client.on('interactionCreate', async button => {
      if (!button.isButton()) return;
      if (!button.customId.startsWith('confirm_spawn_')) return;

      const entityKey = button.customId.replace('confirm_spawn_', '');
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

      await button.showModal(coordModal);
    });
  }
};