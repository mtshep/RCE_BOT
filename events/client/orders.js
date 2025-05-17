const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('orders')
    .setDescription('View your Dumz Paradise order history'),
  async execute(interaction) {
    const userId = interaction.user.id;
    const [orders] = await interaction.client.database_connection.query(
      'SELECT * FROM shop_orders WHERE user_id = ? ORDER BY order_date DESC LIMIT 5',
      [userId]
    );

    if (!orders.length) {
      return interaction.reply({ content: '📦 No orders found.', ephemeral: true });
    }

    const orderMessages = orders.map(order => {
      const items = JSON.parse(order.items)
        .map(i => `• ${i.name} (${i.price} 💠 x${i.quantity})`)
        .join('\n');
      return `🧾 **Order on <t:${Math.floor(new Date(order.order_date).getTime() / 1000)}:R>**\n${items}\n💵 Total: ${order.total.toFixed(2)} Dumz Dollars\n`;
    });

    return interaction.reply({
      content: `📜 Your last ${orders.length} order(s):\n\n${orderMessages.join('\n')}`,
      ephemeral: true,
    });
  },
};