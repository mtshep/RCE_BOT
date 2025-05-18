const getEmbed = (index) => {
  const server = serverNames[index];
  const players = servers[server];

  const pages = Math.ceil(players.length / 40);
  const fields = [];

  for (let i = 0; i < pages; i++) {
    const chunk = players.slice(i * 40, i * 40 + 40);
    fields.push({
      name: pages > 1 ? `Players (Page ${i + 1})` : 'Players',
      value: chunk.map(p => `• ${p}`).join('\n') || 'No players online',
    });
  }

  return new EmbedBuilder()
    .setTitle(`🌴 Dumz Paradise - Online Players`)
    .setDescription(`**Server:** ${server}\n**Online:** ${players.length}`)
    .addFields(fields)
    .setColor(0x00c896)
    .setFooter({ text: `Server ${index + 1} of ${serverNames.length}` });
};