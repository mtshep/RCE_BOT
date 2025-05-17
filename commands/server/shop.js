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
    .setName('DumzzParadiseStore')
    .setDescription('Browse and buy items using Dumz Dollars'),

  async execute(interaction, client) {
    const userId = interaction.user.id;

    // Fetch player
    const [playerRows] = await client.database_connection.query(
      'SELECT * FROM players WHERE discord_id = ?',
      [userId]
    );
    if (!playerRows.length) {
      return interaction.reply({ content: '⚠️ You must be linked to use the shop.', ephemeral: true });
    }
    const player = playerRows[0];

    // Fetch items
    const [items] = await client.database_connection.query(
      'SELECT * FROM shop_items WHERE available_on_shop = TRUE'
    );
    if (!items.length) {
      return interaction.reply({ content: '🛫 No items for sale.', ephemeral: true });
    }

    const categories = [...new Set(items.map(i => i.category))];
    const shopChannel = client.channels.cache.get('1370810336113987594');
    if (!shopChannel) return interaction.reply({ content: '❌ Shop channel not found.', ephemeral: true });

    await interaction.reply({
      content: '🛍️ Welcome to the **Dumz Paradise** shop!',
      embeds: [new EmbedBuilder().setImage('https://dumzparadise.com/shopheader.png')],
      ephemeral: true,
    });

    // Category selector
    const categorySelect = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('select_category')
        .setPlaceholder('🧺 Choose a category')
        .addOptions(
          categories
            .filter(c => typeof c === 'string' && c.trim().length > 0)
            .map(c => ({ label: c, value: c, emoji: '🧺' }))
        )
    );
    await shopChannel.send({ content: '🧭 Select a category:', components: [categorySelect] });

    const basket = [];
    let basketMessage = null;

    const collector = shopChannel.createMessageComponentCollector({ time: 180_000 });

    collector.on('collect', async (i) => {
      if (i.user.id !== userId) return i.reply({ content: 'This menu is not for you.', ephemeral: true });

      if (i.customId === 'select_category') {
        const category = i.values[0];
        const filtered = items.filter(x => x.category === category);

        await i.deferUpdate();
        for (const item of filtered) {
          const embed = new EmbedBuilder()
            .setTitle(`${item.displayName || 'Item'}`)
            .setDescription(
              `💰 ${(typeof item.price === 'number' ? item.price.toFixed(2) : '0.00')} Dumz Dollars\n${String(item.shortName || 'No description')}`
            )
            .setImage(item.image?.startsWith('https://') ? item.image : null)
            .setColor(0x00c896);
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`add_${item.id}`)
              .setLabel(`Add ${String(item.displayName || 'Item')}`)
              .setStyle(ButtonStyle.Primary)
          );
          await shopChannel.send({ embeds: [embed], components: [row] });
        }
      }

      else if (i.customId.startsWith('add_')) {
        const itemId = parseInt(i.customId.split('_')[1]);
        const item = items.find(x => x.id === itemId);
        basket.push(item);
        await i.reply({ content: `✅ Added ${item.displayName} to basket!`, ephemeral: true });

        const summary = basket.map((it, idx) => `• ${it.displayName} — ${it.price} 💠`).join('\n') || 'Empty';
        const total = basket.reduce((sum, it) => sum + it.price, 0).toFixed(2);

        const embed = new EmbedBuilder()
          .setTitle('🧺 Your Basket')
          .setDescription(`${summary}\n\n💰 **Total:** ${total} Dumz Dollars`)
          .setColor(0xf7931e);

        const buttons = basket.map((item, idx) =>
          new ButtonBuilder().setCustomId(`remove_${idx}`).setLabel(`Remove ${String(item.displayName || 'Item')}`).setStyle(ButtonStyle.Danger)
        );

        const rows = [new ActionRowBuilder().addComponents(buttons.slice(0, 5))];
        rows.push(new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('checkout').setLabel('💸 Checkout').setStyle(ButtonStyle.Success)
        ));

        if (!basketMessage) {
          basketMessage = await shopChannel.send({ embeds: [embed], components: rows });
        } else {
          await basketMessage.edit({ embeds: [embed], components: rows });
        }
      }

      else if (i.customId.startsWith('remove_')) {
        const index = parseInt(i.customId.split('_')[1]);
        const removed = basket.splice(index, 1)[0];
        await i.reply({ content: `🗑️ Removed ${removed.displayName}.`, ephemeral: true });

        const summary = basket.map((it, idx) => `• ${it.displayName} — ${it.price} 💠`).join('\n') || 'Empty';
        const total = basket.reduce((sum, it) => sum + it.price, 0).toFixed(2);
        const embed = new EmbedBuilder()
          .setTitle('🧺 Your Basket')
          .setDescription(`${summary}\n\n💰 **Total:** ${total} Dumz Dollars`)
          .setColor(0xf7931e);

        const buttons = basket.map((item, idx) =>
          new ButtonBuilder().setCustomId(`remove_${idx}`).setLabel(`Remove ${String(item.displayName || 'Item')}`).setStyle(ButtonStyle.Danger)
        );

        const rows = [new ActionRowBuilder().addComponents(buttons.slice(0, 5))];
        rows.push(new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('checkout').setLabel('💸 Checkout').setStyle(ButtonStyle.Success)
        ));

        if (basketMessage) await basketMessage.edit({ embeds: [embed], components: rows });
      }

      else if (i.customId === 'checkout') {
        const total = basket.reduce((sum, item) => sum + item.price, 0);
        if (player.currency < total) {
          return i.reply({ content: `❌ Not enough Dumz Dollars. Need ${total}, you have ${player.currency}`, ephemeral: true });
        }

        const [servers] = await client.database_connection.query('SELECT * FROM servers');
        const options = servers.map(s => ({
          label: String(s.name),
          value: String(s.identifier)
        }));
        if (!options.length) {
          return i.reply({ content: '❌ No servers available for delivery.', ephemeral: true });
        }
        const serverMenu = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId('checkout_servers')
            .setPlaceholder('Select servers')
            .addOptions(options)
            .setMinValues(1)
            .setMaxValues(options.length)
        );

        await i.reply({ content: '📦 Where should we deliver?', components: [serverMenu], ephemeral: true });

        const selection = await i.channel.awaitMessageComponent({
          filter: x => x.user.id === userId && x.customId === 'checkout_servers',
          time: 60000
        });

        const selectedServers = selection.values;
        await selection.update({ content: '✅ Order confirmed. Processing...', components: [] });

        await client.database_connection.query(
          'UPDATE players SET currency = currency - ? WHERE id = ?',
          [total, player.id]
        );

        for (const item of basket) {
          if (item.reward_type === 'kit') {
            for (const s of selectedServers) {
              try {
                await client.rce.servers.command(s, `giveto "${player.display_name}" "${item.shortname}" ${item.quantity}`);
              } catch (err) {
                console.error(`[RCE ERROR] ${s}`, err);
              }
            }
          }
        }

        if (basketMessage) {
          await basketMessage.delete().catch(() => {});
          basketMessage = null;
        }

        basket.length = 0;
        return i.followUp({ content: '✅ All items delivered! Thank you for shopping Dumz Paradise.', ephemeral: true });
      }
    });
  }
};