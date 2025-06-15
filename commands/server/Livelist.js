const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { AttachmentBuilder } = require('discord.js');
const { SlashCommandBuilder } = require('discord.js');
async function execute(interaction, client) {
  try {
    const mapUrl = process.env.MAPURL;
    console.log('[INFO] Using MAPURL:', mapUrl);

    await interaction.deferReply({ ephemeral: true });

    const serverIdentifier = interaction.options.getString('server');

    const [[serverRow]] = await client.database_connection.query(
      'SELECT * FROM servers WHERE identifier = ? LIMIT 1',
      [serverIdentifier]
    );
    console.log('[INFO] Retrieved serverRow:', serverRow);

    if (!serverRow) {
      return await interaction.editReply('❌ Invalid server selected.');
    }

    const command = `global.playerlist`;

    const result = await client.rce.servers.command(serverIdentifier, command, true);
    console.log('[DEBUG] Raw result from global.playerlist:', result);

    if (!result || !result.response) {
      return await interaction.editReply('❌ No player data received from server.');
    }

    const displayNames = [...result.response.matchAll(/"DisplayName":\s*"([^"]+)"/g)].map(m => m[1]);
    console.log('[INFO] Player display names:', displayNames);

    if (!displayNames.length) {
      return await interaction.editReply('❌ No players found in response.');
    }

    const playerData = [];

    for (const name of displayNames) {
      const command = `server.printpos "${name}"`;
      try {
        const res = await client.rce.servers.command(serverIdentifier, command, true);
        let location = 'Unavailable';

        if (res && typeof res === 'object' && res.response) {
          location = res.response.trim();
        } else if (typeof res === 'string') {
          const lines = res.split('\n');
          location = lines[1]?.trim() || 'Unavailable';
        }
        console.log(`[INFO] Location for ${name}:`, location);

        playerData.push({ name, location });
      } catch {
        playerData.push({ name, location: 'Error retrieving location' });
      }
    }

    const chunks = [];
    while (playerData.length) chunks.push(playerData.splice(0, 10));

    // Step: Generate map image with player positions
    const MAP_WIDTH = 3500;
    const MAP_HEIGHT = 3500;
    const CANVAS_SIZE = 512;

    const canvas = createCanvas(CANVAS_SIZE, CANVAS_SIZE);
    const ctx = canvas.getContext('2d');

    const mapImage = await loadImage(mapUrl);
    if (!mapImage || !mapImage.width) {
      throw new Error('Failed to load map image from MAPURL.');
    }
    ctx.drawImage(mapImage, 0, 0, CANVAS_SIZE, CANVAS_SIZE);

    ctx.fillStyle = '#00ff88';
    ctx.font = '12px sans-serif';

    for (const { name, location } of chunks.flat()) {
      const match = location.match(/pos\(([-\d.]+), [-\d.]+, ([-\d.]+)\)/);
      if (!match) continue;

      const x = parseFloat(match[1]);
      const z = parseFloat(match[2]);

      const scaledX = (x / MAP_WIDTH) * CANVAS_SIZE;
      const scaledY = (1 - z / MAP_HEIGHT) * CANVAS_SIZE;

      console.log(`[DRAW] ${name} at world (x: ${x}, z: ${z}) => canvas (x: ${scaledX}, y: ${scaledY})`);

      ctx.beginPath();
      ctx.arc(scaledX, scaledY, 4, 0, 2 * Math.PI);
      ctx.fill();

      ctx.fillText(name, scaledX + 5, scaledY - 5);
    }

    const buffer = canvas.toBuffer('image/png');
    console.log('[INFO] Map image buffer generated successfully');
    const attachment = new AttachmentBuilder(buffer, { name: 'map.png' });

    await interaction.editReply({ files: [attachment] });

  } catch (err) {
    console.error('[liveplayers] Uncaught error:', err);
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply('❌ There was an error executing this command.');
    }
  }
}

const data = new SlashCommandBuilder()
  .setName('liveplayers')
  .setDescription('Displays live player locations from the selected server.')
  .addStringOption(option =>
    option.setName('server')
      .setDescription('Select your server')
      .setRequired(true)
  );

module.exports = {
  data,
  execute
};