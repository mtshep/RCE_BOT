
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

    await interaction.reply({
      content: '🛍️ Welcome to the **Dumz Paradise** shop!',
      embeds: [new EmbedBuilder().setImage('https://cdn.dumzparadise.com/shop-banner.png')],
      ephemeral: true,
    });

    const categorySelect = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('select_category')
        .setPlaceholder('🌴 Select a product category')
        .addOptions(categories.map(cat => ({
          label: cat,
          value: cat,
          emoji: '🧺',
        })))
    );

    await shopChannel.send({
      content: '🏝️ Browse by category:',
      components: [categorySelect],
    });

    const basket = [];
    let basketMessage = null;

    const collector = shopChannel.createMessageComponentCollector({ time: 300000 });

    collector.on('collect', async (i) => {
      if (i.user.id !== userId) {
        return i.reply({ content: '⚠️ This menu isn’t for you.', ephemeral: true });
      }

      if (i.customId === 'select_category') {
        const selected = i.values[0];
        const filtered = items.filter(it => it.category === selected);
        await i.deferUpdate();

        for (const item of filtered) {
          const embed = new EmbedBuilder()
            .setColor(0xf7931e)
            .setTitle(item.displayName || 'Item')
            .setDescription(`💰 ${item.price?.toFixed(2)} Dumz Dollars\n\n${item.shortName || 'No description'}`)
            .setImage(item.image?.startsWith('http') ? item.image : null)
            .setFooter({ text: 'Tap below to add this to your basket' });

          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`add_${item.id}`)
              .setLabel(`➕ Add ${item.displayName || 'Item'}`)
              .setStyle(ButtonStyle.Primary)
          );

          await shopChannel.send({ embeds: [embed], components: [row] });
        }
      }

      if (i.customId.startsWith('add_')) {
        const id = parseInt(i.customId.split('_')[1]);
        const item = items.find(x => x.id === id);
        if (!item) return i.reply({ content: '❌ Item not found.', ephemeral: true });

        basket.push(item);
        await i.reply({ content: `✅ Added **${item.displayName}** to your basket.`, ephemeral: true });

        const summary = basket.map((it, ix) =>
          `• ${it.displayName} — ${it.price.toFixed(2)} 💠`
        ).join('\n');

        const total = basket.reduce((s, i) => s + i.price, 0).toFixed(2);

        const embed = new EmbedBuilder()
          .setTitle('🧺 Your Basket')
          .setDescription(`${summary}\n\n💰 **Total:** ${total} Dumz Dollars`)
          .setColor(0x00c896);

        const controls = new ActionRowBuilder().addComponents(
          ...basket.map((it, ix) =>
            new ButtonBuilder()
              .setCustomId(`remove_${ix}`)
              .setLabel(`❌ Remove ${it.displayName}`)
              .setStyle(ButtonStyle.Danger)
          ).slice(0, 5) // Discord limit
        );

        const checkout = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('checkout')
            .setLabel('💸 Checkout')
            .setStyle(ButtonStyle.Success)
        );

        if (!basketMessage) {
          basketMessage = await shopChannel.send({ embeds: [embed], components: [controls, checkout] });
        } else {
          await basketMessage.edit({ embeds: [embed], components: [controls, checkout] });
        }
      }

      if (i.customId.startsWith('remove_')) {
        const idx = parseInt(i.customId.split('_')[1]);
        const removed = basket.splice(idx, 1)[0];

        await i.reply({ content: `🗑️ Removed **${removed.displayName}**.`, ephemeral: true });

        const summary = basket.map((it, ix) =>
          `• ${it.displayName} — ${it.price.toFixed(2)} 💠`
        ).join('\n') || '🧺 Your basket is empty.';

        const total = basket.reduce((s, i) => s + i.price, 0).toFixed(2);

        const embed = new EmbedBuilder()
          .setTitle('🧺 Your Basket')
          .setDescription(`${summary}\n\n💰 **Total:** ${total} Dumz Dollars`)
          .setColor(0x00c896);

        const controls = new ActionRowBuilder().addComponents(
          ...basket.map((it, ix) =>
            new ButtonBuilder()
              .setCustomId(`remove_${ix}`)
              .setLabel(`❌ Remove ${it.displayName}`)
              .setStyle(ButtonStyle.Danger)
          ).slice(0, 5)
        );

        const checkout = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('checkout')
            .setLabel('💸 Checkout')
            .setStyle(ButtonStyle.Success)
        );

        if (basketMessage) {
          await basketMessage.edit({ embeds: [embed], components: [controls, checkout] });
        }
      }

      if (i.customId === 'checkout') {
        const total = basket.reduce((sum, item) => sum + item.price, 0);
        if (player.currency < total) {
          return i.reply({ content: `❌ You need ${total} Dumz Dollars. You have ${player.currency}.`, ephemeral: true });
        }

        const [servers] = await client.database_connection.query('SELECT * FROM servers');
        const menu = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId('select_server')
            .setPlaceholder('📦 Select servers to deliver to')
            .addOptions(servers.map(s => ({
              label: s.name,
              value: s.identifier
            })))
            .setMinValues(1)
            .setMaxValues(servers.length)
        );

        await i.reply({ content: '📍 Choose where to deliver your items:', components: [menu], ephemeral: true });

        const selection = await i.channel.awaitMessageComponent({
          filter: x => x.user.id === userId && x.customId === 'select_server',
          time: 60000
        });

        const selected = selection.values;
        await selection.update({ content: '🚚 Delivering your order...', components: [] });

        await client.database_connection.query(
          'UPDATE players SET currency = currency - ? WHERE id = ?',
          [total, player.id]
        );

        for (const item of basket) {
          if (item.reward_type === 'kit') {
            for (const sid of selected) {
              try {
                await client.rce.servers.command(sid, `giveto "${player.display_name}" "${item.shortname}" ${item.quantity}`);
              } catch (err) {
                console.error('RCE failed for', sid, err);
              }
            }
          }
        }

        basket.length = 0;
        if (basketMessage) await basketMessage.delete().catch(() => {});
        await i.followUp({ content: '✅ Your order has been delivered. Thanks for shopping Dumz Paradise!', ephemeral: true });
      }
    });
  }
};