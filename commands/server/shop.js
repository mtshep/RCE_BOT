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
    const [playerRows] = await client.database_connection.query(
      'SELECT * FROM players WHERE discord_id = ?',
      [userId]
    );

    if (!playerRows.length) {
      return interaction.reply({ content: '⚠️ You must be linked to use the shop.', ephemeral: true });
    }

    const player = playerRows[0];

    const [serverRows] = await client.database_connection.query(
      'SELECT shop_channel_id FROM servers WHERE server_id = ? LIMIT 1',
      [player.server]
    );

    const shopChannelId = serverRows?.[0]?.shop_channel_id;
    if (!shopChannelId) {
      console.error(`[SHOP ERROR] No shop_channel_id found for server ID: ${player.server}`);
      return interaction.reply({ content: '❌ Shop channel not configured for this server.', ephemeral: true });
    }
    const shopChannel = client.channels.cache.get(shopChannelId);

    const [items] = await client.database_connection.query(
      'SELECT * FROM shop_items WHERE available_on_shop = TRUE'
    );

    if (!items.length) {
      return interaction.reply({ content: '🛒 No items found in the shop.', ephemeral: true });
    }

    const categories = [...new Set(items.map(i => i.category))];

    const basket = [];

    // Check if user has existing orders
    const [existingOrders] = await client.database_connection.query(
      'SELECT COUNT(*) as count FROM orders WHERE user_id = ?',
      [userId]
    );
    const hasOrders = existingOrders[0].count > 0;

    const embed = new EmbedBuilder()
      .setTitle('🛍️ Welcome to Dumz Paradise')
      .setImage('https://dumzparadise.com/shopheader.png')
      .setColor(0xf7931e)
      .setDescription('Tap below to browse categories and build your basket.');

    const startButton = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('start_shopping')
        .setLabel('🛒 Start Shopping')
        .setStyle(ButtonStyle.Success),
      ...(hasOrders ? [
        new ButtonBuilder()
          .setCustomId('view_orders')
          .setLabel('📦 View Orders')
          .setStyle(ButtonStyle.Secondary)
      ] : [])
    );

    // Auto-delete old shop messages from the same user
    const recentMessages = await shopChannel.messages.fetch({ limit: 10 });
    const oldShopMessages = recentMessages.filter(m =>
      m.author.id === client.user.id &&
      m.embeds[0]?.title?.includes('Welcome to Dumz Paradise')
    );
    for (const msg of oldShopMessages.values()) {
      await msg.delete().catch(() => {});
    }
    // Only send persistent shop button message, not the main shop UI
    await interaction.reply({ content: '🛍️ You can open the shop using the button in <#' + shopChannel.id + '>', ephemeral: true });

    // Optionally create a persistent Open Shop button in the shop channel
    const persistentShopMessage = await shopChannel.send({
      embeds: [
        new EmbedBuilder()
          .setTitle('🛍️ Open Dumz Paradise Shop')
          .setDescription('Click below to start shopping using your Dumz Dollars.')
          .setColor(0xf7931e)
          .setImage('https://dumzparadise.com/shopheader.png')
      ],
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('persistent_shop_button')
            .setLabel('🛍️ Open Shop')
            .setStyle(ButtonStyle.Primary)
        )
      ]
    });
    try {
      await persistentShopMessage.pin();
    } catch (e) {
      // Ignore pinning errors silently
    }
    // No main collector here, main shop UI is now handled by persistent_shop_button

    let currentCategory = null;
    let currentItem = null;

    function getCategorySelectRow() {
      return new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('select_category')
          .setPlaceholder('🌴 Select a product category')
          .addOptions(categories.map(cat => ({
            label: cat,
            value: cat,
            emoji: '🧺',
          })))
      );
    }

    function getItemsListEmbed(categoryItems, category) {
      const description = categoryItems.map(item => `• ${item.displayName || 'Item'} — 💰 ${item.price.toFixed(2)} Dumz Dollars`).join('\n') || 'No items available.';
      return new EmbedBuilder()
        .setTitle(`🛍️ Category: ${category}`)
        .setDescription(description + '\n\nSelect an item below to view details.')
        .setColor(0xf7931e);
    }

    // Paginated version of getItemsSelectRow
    function getItemsSelectRow(categoryItems, page = 0) {
      const pageSize = 25;
      const start = page * pageSize;
      const pagedItems = categoryItems.slice(start, start + pageSize);

      const options = pagedItems
        .filter(item =>
          typeof item.id === 'number' &&
          !Number.isNaN(item.id) &&
          typeof item.displayName === 'string' &&
          item.displayName.trim().length > 0
        )
        .map(item => ({
          label: String(item.displayName).trim(),
          value: String(item.id),
          description: item.shortName
            ? String(item.shortName).trim().substring(0, 50)
            : undefined,
          emoji: '📦',
        }));

      return new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`select_item_page_${page}`)
          .setPlaceholder(`🛒 Select an item (Page ${page + 1})`)
          .addOptions(options)
      );
    }

    function getItemPreviewEmbed(item) {
      return new EmbedBuilder()
        .setTitle(item.displayName || 'Item Preview')
        .setDescription(`💰 Price: ${item.price.toFixed(2)} Dumz Dollars\n\n${item.shortName || 'No description'}`)
        .setImage(item.image?.startsWith('http') ? item.image : null)
        .setColor(0xf7931e);
    }

    function getItemActionRow(item) {
      return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`add_${item.id}`)
          .setLabel(`➕ Add ${item.displayName || 'Item'}`)
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('back_to_categories')
          .setLabel('🔙 Back to Categories')
          .setStyle(ButtonStyle.Secondary)
      );
    }

    function getBasketSummaryEmbed() {
      if (basket.length === 0) {
        return new EmbedBuilder()
          .setTitle('🧺 Your Basket is Empty')
          .setDescription('Add items to your basket to see them here.')
          .setColor(0xf7931e);
      }
      const summary = basket.map((it, ix) =>
        `• ${it.displayName} — ${it.price.toFixed(2)} 💠`
      ).join('\n');
      const total = basket.reduce((s, i) => s + i.price, 0).toFixed(2);
      return new EmbedBuilder()
        .setTitle('🧺 Your Basket')
        .setDescription(`${summary}\n\n💰 **Total:** ${total} Dumz Dollars`)
        .setColor(0xf7931e);
    }

    function getBasketActionRow() {
      const removeButtons = basket.slice(0, 5).map((it, ix) =>
        new ButtonBuilder()
          .setCustomId(`remove_${ix}`)
          .setLabel(`❌ Remove ${it.displayName}`)
          .setStyle(ButtonStyle.Danger)
      );
      const controls = new ActionRowBuilder().addComponents(removeButtons);
      const checkout = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('checkout')
          .setLabel('💸 Checkout')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('continue_shopping')
          .setLabel('🛍️ Continue Shopping')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('clear_basket')
          .setLabel('🗑️ Clear Basket')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('view_orders')
          .setLabel('📦 View Orders')
          .setStyle(ButtonStyle.Secondary)
      );
      return [controls, checkout];
    }

    // Handler for persistent shop button (in persistent message)
    client.on('interactionCreate', async i => {
      try {
        if (!i.isButton() && !i.isStringSelectMenu()) return;

        // Only allow in the shop channel
        if (i.channelId !== shopChannel.id) return;

        // All your if/else logic goes here:
        if (i.customId === 'persistent_shop_button') {
          // Only allow in the shop channel
          if (i.channelId !== shopChannel.id) return;
          await i.deferUpdate();

          // Rebuild shop interface
          const [playerRows] = await client.database_connection.query(
            'SELECT * FROM players WHERE discord_id = ?',
            [i.user.id]
          );

          if (!playerRows.length) {
            return i.followUp({ content: '⚠️ You must be linked to use the shop.', ephemeral: true });
          }

          const player = playerRows[0];
          const [existingOrders] = await client.database_connection.query(
            'SELECT COUNT(*) as count FROM orders WHERE user_id = ?',
            [i.user.id]
          );
          const hasOrders = existingOrders[0].count > 0;

          const startEmbed = new EmbedBuilder()
            .setTitle('🛍️ Welcome to Dumz Paradise')
            .setImage('https://dumzparadise.com/shopheader.png')
            .setColor(0xf7931e)
            .setDescription('Tap below to browse categories and build your basket.');

          const startButton = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId('start_shopping')
              .setLabel('🛒 Start Shopping')
              .setStyle(ButtonStyle.Success),
            ...(hasOrders ? [
              new ButtonBuilder()
                .setCustomId('view_orders')
                .setLabel('📦 View Orders')
                .setStyle(ButtonStyle.Secondary)
            ] : [])
          );

          // Clear existing session if any
          if (typeof activeShopSessions === "undefined") {
            global.activeShopSessions = new Map();
          }
          if (activeShopSessions.has(i.user.id)) {
            const previous = activeShopSessions.get(i.user.id);
            clearTimeout(previous.timeout);
            try {
              await previous.message.delete().catch(() => {});
            } catch (_) {}
            activeShopSessions.delete(i.user.id);
          }

          const startMsg = await i.channel.send({ embeds: [startEmbed], components: [startButton] });

          let secondsRemaining = 60;

          const countdownInterval = setInterval(async () => {
            secondsRemaining -= 10;
            if (secondsRemaining <= 0) return;
            const embed = EmbedBuilder.from(startEmbed).setFooter({ text: `⏳ Session will expire in ${secondsRemaining} seconds...` });
            try {
              await startMsg.edit({ embeds: [embed], components: [startButton] });
            } catch (_) {}
          }, 10000);

          const timeout = setTimeout(async () => {
            clearInterval(countdownInterval);
            try {
              await startMsg.delete().catch(() => {});
            } catch (_) {}
            activeShopSessions.delete(i.user.id);
          }, 60000);

          activeShopSessions.set(i.user.id, { message: startMsg, timeout });
        } else if (i.customId === 'start_shopping' || i.customId === 'continue_shopping') {
          // Show category select
          currentCategory = null;
          currentItem = null;
          await i.update({
            embeds: [new EmbedBuilder()
              .setTitle('🛍️ Browse Categories')
              .setDescription('Select a category to view its items.')
              .setColor(0xf7931e)
            ],
            components: [getCategorySelectRow()]
          });
        } else if (i.customId === 'select_category') {
          const selectedCategory = i.values[0];
          currentCategory = selectedCategory;
          currentItem = null;
          const filteredItems = items.filter(it => it.category === selectedCategory);
          const page = 0;
          const pageButtons = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`items_prev_${page}`)
              .setLabel('⬅️ Prev')
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(true),
            new ButtonBuilder()
              .setCustomId(`items_next_${page}`)
              .setLabel('➡️ Next')
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(filteredItems.length <= 25),
            new ButtonBuilder()
              .setCustomId('select_another_category')
              .setLabel('🧭 Select Another Category')
              .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
              .setCustomId('back_to_start')
              .setLabel('🔙 Back to Start')
              .setStyle(ButtonStyle.Secondary)
          );
          await i.update({
            embeds: [getItemsListEmbed(filteredItems, selectedCategory)],
            components: [getItemsSelectRow(filteredItems, page), pageButtons]
          });
        } else if (i.customId.startsWith('select_item_page_')) {
          // Extract page from customId
          const match = i.customId.match(/^select_item_page_(\d+)$/);
          const page = match ? parseInt(match[1]) : 0;
          const filteredItems = items.filter(it => it.category === currentCategory);
          const itemId = parseInt(i.values[0]);
          const item = items.find(it => it.id === itemId);
          if (!item) {
            return i.reply({ content: '❌ Item not found.', ephemeral: true });
          }
          currentItem = item;
          await i.update({
            embeds: [getItemPreviewEmbed(item)],
            components: [getItemActionRow(item)]
          });
        } else if (i.customId.startsWith('items_next_') || i.customId.startsWith('items_prev_')) {
          // Pagination for items select menu
          const isNext = i.customId.startsWith('items_next_');
          const pageMatch = i.customId.match(/_(\d+)$/);
          let page = pageMatch ? parseInt(pageMatch[1]) : 0;
          const filteredItems = items.filter(it => it.category === currentCategory);
          const totalPages = Math.ceil(filteredItems.length / 25);
          page = isNext ? page + 1 : page - 1;
          if (page < 0) page = 0;
          if (page >= totalPages) page = totalPages - 1;
          const pageButtons = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`items_prev_${page}`)
              .setLabel('⬅️ Prev')
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(page === 0),
            new ButtonBuilder()
              .setCustomId(`items_next_${page}`)
              .setLabel('➡️ Next')
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(page >= totalPages - 1),
            new ButtonBuilder()
              .setCustomId('select_another_category')
              .setLabel('🧭 Select Another Category')
              .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
              .setCustomId('back_to_start')
              .setLabel('🔙 Back to Start')
              .setStyle(ButtonStyle.Secondary)
          );
          await i.update({
            embeds: [getItemsListEmbed(filteredItems, currentCategory)],
            components: [getItemsSelectRow(filteredItems, page), pageButtons]
          });
        } else if (i.customId.startsWith('add_')) {
          const id = parseInt(i.customId.split('_')[1]);
          const item = items.find(x => x.id === id);
          if (!item) return i.reply({ content: '❌ Item not found.', ephemeral: true });

          basket.push(item);
          // Show basket summary with option to continue shopping or checkout
          await i.update({
            embeds: [getBasketSummaryEmbed()],
            components: getBasketActionRow()
          });
        } else if (i.customId.startsWith('remove_')) {
          const idx = parseInt(i.customId.split('_')[1]);
          if (idx >= 0 && idx < basket.length) {
            basket.splice(idx, 1);
          }
          if (basket.length === 0) {
            await i.update({
              embeds: [getBasketSummaryEmbed()],
              components: [
                new ActionRowBuilder().addComponents(
                  new ButtonBuilder()
                    .setCustomId('continue_shopping')
                    .setLabel('🛍️ Continue Shopping')
                    .setStyle(ButtonStyle.Primary)
                )
              ]
            });
          } else {
            await i.update({
              embeds: [getBasketSummaryEmbed()],
              components: getBasketActionRow()
            });
          }
        } else if (i.customId === 'checkout') {
          if (basket.length === 0) {
            return i.reply({ content: '🧺 Your basket is empty.', ephemeral: true });
          }
          const total = basket.reduce((sum, item) => sum + item.price, 0);
          if (player.currency < total) {
            return i.reply({ content: `❌ You need ${total.toFixed(2)} Dumz Dollars. You have ${player.currency.toFixed(2)}.`, ephemeral: true });
          }

          const [servers] = await client.database_connection.query('SELECT * FROM servers');
          // Only include servers with valid identifier fields
          const validServers = servers.filter(s =>
            typeof s.identifier === 'string' &&
            s.identifier.trim().length > 0
          );
          if (!validServers.length) {
            return i.reply({ content: '❌ No servers available for delivery.', ephemeral: true });
          }

          const serverSelect = new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
              .setCustomId('select_server')
              .setPlaceholder('📦 Select servers to deliver to')
              .addOptions(validServers.map(s => ({
                label: s.identifier,
                value: s.identifier
              })))
              .setMinValues(1)
              .setMaxValues(validServers.length)
          );

          await i.update({
            embeds: [new EmbedBuilder()
              .setTitle('📍 Select Delivery Servers')
              .setDescription('Choose one or more servers to deliver your items to.')
              .setColor(0xf7931e)
            ],
            components: [serverSelect,
              new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId('cancel_checkout')
                  .setLabel('❌ Cancel')
                  .setStyle(ButtonStyle.Danger)
              )
            ]
          });
        } else if (i.customId === 'select_server') {
          const selectedServers = i.values;
          await i.update({
            embeds: [new EmbedBuilder()
              .setTitle('🚚 Delivering Your Order')
              .setDescription('Processing your purchase and delivering items...')
              .setColor(0xf7931e)
            ],
            components: []
          });

          const total = basket.reduce((s, i) => s + i.price, 0);

          await client.database_connection.query(
            'UPDATE players SET currency = currency - ? WHERE id = ?',
            [total, player.id]
          );

          for (const item of basket) {
            if (item.reward_type === 'kit') {
              for (const sid of selectedServers) {
                const command = `giveto "${player.display_name}" "${item.shortName}" ${item.quantity}`;
                console.log(`[SHOP DELIVERY] Sending to server ${sid}: ${command}`);
                try {
                  const response = await client.rce.servers.command(sid, command);
                  console.log(`[SHOP DELIVERY RESPONSE] Server ${sid}:`, response);
                } catch (err) {
                  console.error(`[SHOP DELIVERY ERROR] Failed on server ${sid}:`, err);
                }
              }
            }
          }

          // Record the order
          const orderData = {
            user_id: userId,
            total,
            items: JSON.stringify(
              basket.map(i => ({
                name: i.displayName,
                price: i.price,
                quantity: i.quantity || 1,
              }))
            ),
            order_date: new Date()
          };

          await client.database_connection.query(
            'INSERT INTO orders (user_id, total, items, order_date) VALUES (?, ?, ?, ?)',
            [orderData.user_id, orderData.total, orderData.items, orderData.order_date]
          );

          basket.length = 0;

          await i.followUp({ content: '✅ Your order has been delivered. Thanks for shopping Dumz Paradise!', ephemeral: true });

          // Schedule deletion of the "Delivering Your Order" embed after 5 seconds
          setTimeout(() => {
            i.message.delete().catch(() => {});
          }, 5000);

          // Reset main message to start screen
          const startEmbed = new EmbedBuilder()
            .setTitle('🛍️ Welcome to Dumz Paradise')
            .setImage('https://dumzparadise.com/shopheader.png')
            .setColor(0xf7931e)
            .setDescription('Tap below to browse categories and build your basket.');

          // Re-check if user has orders after checkout
          const [existingOrders2] = await client.database_connection.query(
            'SELECT COUNT(*) as count FROM orders WHERE user_id = ?',
            [userId]
          );
          const hasOrders2 = existingOrders2[0].count > 0;
          const startBtn = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId('start_shopping')
              .setLabel('🛒 Start Shopping')
              .setStyle(ButtonStyle.Success),
            ...(hasOrders2 ? [
              new ButtonBuilder()
                .setCustomId('view_orders')
                .setLabel('📦 View Orders')
                .setStyle(ButtonStyle.Secondary)
            ] : [])
          );
          // No mainMessage to edit here, since main shop UI is now per-user via persistent_shop_button
        } else if (i.customId === 'back_to_categories') {
          if (!currentCategory) {
            // Show categories again
            await i.update({
              embeds: [new EmbedBuilder()
                .setTitle('🛍️ Browse Categories')
                .setDescription('Select a category to view its items.')
                .setColor(0xf7931e)
              ],
              components: [getCategorySelectRow()]
            });
          } else {
            // Show items list for current category, with pagination
            const filteredItems = items.filter(it => it.category === currentCategory);
            const page = 0;
            const totalPages = Math.ceil(filteredItems.length / 25);
            const pageButtons = new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId(`items_prev_${page}`)
                .setLabel('⬅️ Prev')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(true),
              new ButtonBuilder()
                .setCustomId(`items_next_${page}`)
                .setLabel('➡️ Next')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(filteredItems.length <= 25),
              new ButtonBuilder()
                .setCustomId('select_another_category')
                .setLabel('🧭 Select Another Category')
                .setStyle(ButtonStyle.Secondary),
              new ButtonBuilder()
                .setCustomId('back_to_start')
                .setLabel('🔙 Back to Start')
                .setStyle(ButtonStyle.Secondary)
            );
            await i.update({
              embeds: [getItemsListEmbed(filteredItems, currentCategory)],
              components: [getItemsSelectRow(filteredItems, page), pageButtons]
            });
          }
        } else if (i.customId === 'back_to_start') {
          // Show start screen
          const startEmbed = new EmbedBuilder()
            .setTitle('🛍️ Welcome to Dumz Paradise')
            .setImage('https://dumzparadise.com/shopheader.png')
            .setColor(0xf7931e)
            .setDescription('Tap below to browse categories and build your basket.');

          // Re-check if user has orders
          const [existingOrders2] = await client.database_connection.query(
            'SELECT COUNT(*) as count FROM orders WHERE user_id = ?',
            [userId]
          );
          const hasOrders2 = existingOrders2[0].count > 0;
          const startBtn = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId('start_shopping')
              .setLabel('🛒 Start Shopping')
              .setStyle(ButtonStyle.Success),
            ...(hasOrders2 ? [
              new ButtonBuilder()
                .setCustomId('view_orders')
                .setLabel('📦 View Orders')
                .setStyle(ButtonStyle.Secondary)
            ] : [])
          );

          currentCategory = null;
          currentItem = null;

          await i.update({ embeds: [startEmbed], components: [startBtn] });
        } else if (i.customId === 'select_another_category') {
          currentCategory = null;
          currentItem = null;
          await i.update({
            embeds: [new EmbedBuilder()
              .setTitle('🛍️ Browse Categories')
              .setDescription('Select a category to view its items.')
              .setColor(0xf7931e)
            ],
            components: [getCategorySelectRow()]
          });
        } else if (i.customId === 'cancel_checkout') {
          // Cancel checkout and show basket summary again
          if (basket.length === 0) {
            await i.update({
              embeds: [getBasketSummaryEmbed()],
              components: [
                new ActionRowBuilder().addComponents(
                  new ButtonBuilder()
                    .setCustomId('continue_shopping')
                    .setLabel('🛍️ Continue Shopping')
                    .setStyle(ButtonStyle.Primary)
                )
              ]
            });
          } else {
            await i.update({
              embeds: [getBasketSummaryEmbed()],
              components: getBasketActionRow()
            });
          }
        } else if (i.customId === 'clear_basket') {
          basket.length = 0;
          await i.update({
            embeds: [getBasketSummaryEmbed()],
            components: [
              new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId('continue_shopping')
                  .setLabel('🛍️ Continue Shopping')
                  .setStyle(ButtonStyle.Primary)
              )
            ]
          });
        } else if (i.customId === 'view_orders') {
          const [orders] = await client.database_connection.query(
            'SELECT * FROM orders WHERE user_id = ? ORDER BY order_date DESC',
            [userId]
          );

          if (!orders.length) {
            return i.reply({ content: '📦 No orders found.', ephemeral: true });
          }

          let currentPage = 0;
          const ordersPerPage = 1;
          const totalPages = Math.ceil(orders.length / ordersPerPage);

          const buildOrderEmbed = (page) => {
            const order = orders[page];
            const items = JSON.parse(order.items)
              .map(it => `• ${it.name} (${it.price} 💠 x${it.quantity})`)
              .join('\n');
            return {
              embeds: [
                new EmbedBuilder()
                  .setTitle(`🧾 Order from <t:${Math.floor(new Date(order.order_date).getTime() / 1000)}:R>`)
                  .setDescription(`${items}\n\n💵 Total: ${order.total.toFixed(2)} Dumz Dollars`)
                  .setColor(0xf7931e)
              ],
              components: [
                new ActionRowBuilder().addComponents(
                  new ButtonBuilder()
                    .setCustomId('prev_order')
                    .setLabel('⬅️ Prev')
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(page === 0),
                  new ButtonBuilder()
                    .setCustomId('next_order')
                    .setLabel('➡️ Next')
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(page >= totalPages - 1)
                )
              ],
              ephemeral: true
            };
          };

          await i.reply(buildOrderEmbed(currentPage));

          const orderCollector = i.channel.createMessageComponentCollector({
            filter: int => int.user.id === userId,
            time: 60000
          });

          orderCollector.on('collect', async int => {
            if (int.customId === 'prev_order') currentPage = Math.max(currentPage - 1, 0);
            if (int.customId === 'next_order') currentPage = Math.min(currentPage + 1, totalPages - 1);
            await int.update(buildOrderEmbed(currentPage));
          });
        } else if (i.customId === 'clear_orders') {
          await client.database_connection.query(
            'DELETE FROM orders WHERE user_id = ?',
            [userId]
          );
          return i.reply({ content: '🗑️ Your order history has been cleared.', ephemeral: true });
        }
      } catch (err) {
        console.error('[SHOP INTERACTION ERROR]', err);
        if (!i.replied && !i.deferred) {
          await i.reply({ content: '❌ Something went wrong handling this interaction.', ephemeral: true });
        }
      }
    });
  }
};