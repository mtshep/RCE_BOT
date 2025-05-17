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
    let basketMessage = null;

    const collector = interaction.channel.createMessageComponentCollector({
      time: 120_000,
      filter: (i) => i.user.id === userId,
    });

    collector.on('collect', async (i) => {
      if (i.customId === 'select_category') {
        const selectedCategory = i.values[0];
        const categoryItems = items.filter(item => item.category === selectedCategory);

        const fields = categoryItems.map(item => ({
          name: `🛒 ${item.displayName}`,
          value: `💰 **${item.price.toFixed(2)} Dumz Dollars**\n${item.shortName || 'No description'}`,
          inline: true,
        }));

        const embed = new EmbedBuilder()
          .setTitle(`🛍️ ${selectedCategory} Catalogue`)
          .setDescription(`Showing ${categoryItems.length} item(s)`)
          .setColor(0x00c896)
          .setThumbnail('https://cdn.dumzparadise.com/logo.png')
          .addFields(fields.slice(0, 25)); // max 25 fields

        await shopChannel.send({ embeds: [embed] });

        for (const item of categoryItems) {
          const imageEmbed = new EmbedBuilder()
            .setImage(item.image?.startsWith('http') ? item.image : null)
            .setColor(0x00c896)
            .setFooter({ text: `Click below to add ${item.displayName} to your basket.` });

          const button = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`add_${item.id}`)
              .setLabel(`Add ${item.displayName}`)
              .setStyle(ButtonStyle.Primary)
          );

          await shopChannel.send({ embeds: [imageEmbed], components: [button] });
        }

        await i.deferUpdate();
      } else if (i.customId.startsWith('add_')) {
        const itemId = parseInt(i.customId.split('_')[1]);
        const item = items.find(it => it.id === itemId);
        basket.push(item);
        const basketPreview = basket
          .map(i => `• ${i.displayName} — ${i.price.toFixed(2)} 💠`)
          .join('\n');
        const basketTotal = basket.reduce((sum, i) => sum + i.price, 0);
        await i.reply({
          content: `✅ **${item.displayName}** added to basket!\n\n🧺 **Current Basket:**\n${basketPreview}\n\n💰 **Total:** ${basketTotal.toFixed(2)} Dumz Dollars`,
          ephemeral: true,
        });
        // Live persistent basket preview
        const basketSummary = basket
          .map(i => `• ${i.displayName} — ${i.price.toFixed(2)} 💠`)
          .join('\n');
        const basketTotalLive = basket.reduce((sum, i) => sum + i.price, 0).toFixed(2);
        const basketEmbed = new EmbedBuilder()
          .setTitle('🧺 Your Basket')
          .setDescription(`${basketSummary}\n\n💰 **Total:** ${basketTotalLive} Dumz Dollars`)
          .setColor(0xf7931e);

        const removeButtons = basket.map((item, idx) =>
          new ButtonBuilder()
            .setCustomId(`remove_${idx}`)
            .setLabel(`Remove ${item.displayName}`)
            .setStyle(ButtonStyle.Danger)
        );

        const basketRow = new ActionRowBuilder().addComponents(removeButtons.slice(0, 5)); // Max 5 per row

        if (!basketMessage) {
          basketMessage = await shopChannel.send({
            embeds: [basketEmbed],
            components: [basketRow],
          });
        } else {
          await basketMessage.edit({
            embeds: [basketEmbed],
            components: [basketRow],
          });
        }
      } else if (i.customId.startsWith('remove_')) {
        const index = parseInt(i.customId.split('_')[1]);
        const removed = basket.splice(index, 1)[0];

        const updatedBasketSummary = basket
          .map(i => `• ${i.displayName} — ${i.price.toFixed(2)} 💠`)
          .join('\n') || '🧺 Basket is now empty.';
        const updatedTotal = basket.reduce((sum, i) => sum + i.price, 0).toFixed(2);
        const updatedEmbed = new EmbedBuilder()
          .setTitle('🧺 Your Basket')
          .setDescription(`${updatedBasketSummary}\n\n💰 **Total:** ${updatedTotal} Dumz Dollars`)
          .setColor(0xf7931e);

        const updatedButtons = basket.map((item, idx) =>
          new ButtonBuilder()
            .setCustomId(`remove_${idx}`)
            .setLabel(`Remove ${item.displayName}`)
            .setStyle(ButtonStyle.Danger)
        );
        const updatedRow = new ActionRowBuilder().addComponents(updatedButtons.slice(0, 5));

        await basketMessage.edit({
          embeds: [updatedEmbed],
          components: [updatedRow],
        });

        await i.reply({ content: `🗑️ Removed **${removed.displayName}** from your basket.`, ephemeral: true });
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

        // Clear basket and basket message before stopping collector
        if (basketMessage) {
          await basketMessage.delete().catch(() => {});
          basketMessage = null;
        }
        basket.length = 0;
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