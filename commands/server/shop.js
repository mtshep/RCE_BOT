const {
  SlashCommandBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shop')
    .setDescription('Browse and buy items using Dumz Dollars'),

  async execute(interaction, client) {
    const userId = interaction.user.id;

    // Fetch player info
    const [playerRows] = await client.database_connection.query(
      'SELECT * FROM players WHERE discord_id = ?',
      [userId]
    );

    if (!playerRows.length) {
      return interaction.reply({
        content: '⚠️ You must be linked to use the shop.',
        ephemeral: true,
      });
    }

    const player = playerRows[0];

    // Get all available items
    const [items] = await client.database_connection.query(
      'SELECT * FROM shop_items WHERE available_on_shop = TRUE'
    );

    if (!items.length) {
      return interaction.reply({ content: '🛫 No items are currently for sale.', ephemeral: true });
    }

    // Group by category
    const categories = [...new Set(items.map(item => item.category))];

    // Send banner embed
    await interaction.reply({
      content: '🛍️ Welcome to the **Dumz Paradise** shop!',
      embeds: [
        new EmbedBuilder().setImage('https://cdn.dumzparadise.com/shop-banner.png'),
      ],
      ephemeral: true,
    });

    const shopChannel = client.channels.cache.get('1370810336113987594');
    if (!shopChannel) {
      return interaction.followUp({
        content: '❌ Shop channel not found. Please contact an admin.',
        ephemeral: true,
      });
    }

    // Send category selection menu
    const categorySelectMenu = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('select_category')
        .setPlaceholder('Choose a category')
        .addOptions(
          categories.map(category => ({
            label: category,
            value: category,
            emoji: '🧺',
          }))
        )
    );
    await shopChannel.send({
      content: 'Select a category to browse:',
      components: [categorySelectMenu],
    });

    const basket = [];

    const collector = interaction.channel.createMessageComponentCollector({
      time: 120_000,
      filter: (i) => i.user.id === userId,
    });

    collector.on('collect', async (i) => {
      if (i.customId === 'select_category') {
        const selectedCategory = i.values[0];
        const categoryItems = items.filter(item => item.category === selectedCategory);
        
        const embeds = categoryItems.map(item =>
          new EmbedBuilder()
            .setColor(0x00c896)
            .setTitle(item.displayName)
            .setDescription(`💰 **${item.price.toFixed(2)} Dumz Dollars**\n\n${item.shortName || 'No description'}`)
            .setImage(item.image?.startsWith('http') ? item.image : null)
            .setFooter({ text: 'Click below to add to basket.' })
        );

        const buttons = categoryItems.map(item =>
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`add_${item.id}`)
              .setLabel(`Add ${item.displayName}`)
              .setStyle(ButtonStyle.Primary)
          )
        );

        for (let j = 0; j < embeds.length; j++) {
          await shopChannel.send({
            embeds: [embeds[j]],
            components: [buttons[j]],
          });
        }

        await i.deferUpdate();
      } else if (i.customId.startsWith('add_')) {
        const itemId = parseInt(i.customId.split('_')[1]);
        const item = items.find(it => it.id === itemId);
        basket.push(item);
        await i.reply({ content: `✅ **${item.displayName}** added to basket!`, ephemeral: true });
      } else if (i.customId === 'checkout') {
        const total = basket.reduce((sum, item) => sum + item.price, 0);
        if (player.currency < total) {
          return i.reply({ content: `❌ Not enough Dumz Dollars! You need ${total}, but only have ${player.currency}.`, ephemeral: true });
        }

        // Ask user to select servers for delivery
        const [serverRows] = await client.database_connection.query('SELECT * FROM servers');
        const serverOptions = serverRows.map(server => ({
          label: `${server.name} (${server.identifier})`,
          value: String(server.identifier),
        }));
        const serverSelectRow = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId('checkout_select_servers')
            .setPlaceholder('Select servers to deliver purchases to')
            .setMinValues(1)
            .setMaxValues(serverOptions.length)
            .addOptions(serverOptions)
        );
        await i.reply({
          content: '📦 Please select the server(s) where you want your items delivered:',
          components: [serverSelectRow],
          ephemeral: true,
        });

        const serverSelection = await i.channel.awaitMessageComponent({
          filter: (c) => c.user.id === userId && c.customId === 'checkout_select_servers',
          time: 60_000,
        });
        const selectedServerIdentifiers = serverSelection.values;
        await serverSelection.update({ content: '✅ Servers selected. Completing your order...', components: [] });

        // Deduct currency
        await client.database_connection.query(
          'UPDATE players SET currency = currency - ? WHERE id = ?',
          [total, player.id]
        );

        console.log(`[SHOP] Player display name: ${player.display_name}`);

        // Issue all rewards
        for (const item of basket) {
          if (item.reward_type === 'kit') {
            for (const serverIdentifier of selectedServerIdentifiers) {
              try {
                const result = await client.rce.servers.command(serverIdentifier, `giveto "${player.display_name}" "${item.shortname}" ${item.quantity}`);
                console.log(`[SHOP] ✅ RCE Response from ${serverIdentifier}:`, result);
              } catch (err) {
                console.error(`[SHOP] ❌ RCE ERROR on ${serverIdentifier}:`, err);
              }
            }
          }
        }

        collector.stop();
        return i.update({
          content: `✅ You successfully purchased:\n${basket.map(i => `• ${i.name} (${i.price} 💠)`).join('\n')}\nNew balance: **${player.currency - total}** 💠`,
          embeds: [],
          components: [],
        });
      }
    });
  },
};