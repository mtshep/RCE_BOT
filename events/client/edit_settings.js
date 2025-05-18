const {
  Events,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    if (interaction.isButton()) {
      // Extract the custom ID from the interaction
      const button = interaction.customId;

      // Check if the interaction is for the "Edit" button
      if (button.startsWith('edit_settings_')) {
        const server_id = button.split('_')[2]; // Extract server ID from customId

        // Fetch current settings from the database
        const [settings] = await client.database_connection.query(
          'SELECT * FROM servers WHERE server_id = ?',
          [server_id]
        );

        if (!settings.length) {
          return interaction.reply({
            content: '❌ Server settings not found.',
            ephemeral: true,
          });
        }

        const server = settings[0];
        const modal = new client.discord.ModalBuilder()
          .setCustomId(`edit_settings_modal_${server_id}_page_1`)
          .setTitle('Edit Server Settings - Page 1/3')
          .addComponents(
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('shop_channel_id')
                .setLabel('Shop Channel ID')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.shop_channel_id || '')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('settings_channel_id')
                .setLabel('Settings Channel ID')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.settings_channel_id || '')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('welcome_channel_id')
                .setLabel('Welcome Channel ID')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.welcome_channel_id || '')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('rules_channel_id')
                .setLabel('Rules Channel ID')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.rules_channel_id || '')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('admin_role_id')
                .setLabel('Admin Role ID')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.admin_role_id || '')
            )
          );

        // Add modal pagination logic for all server settings (Pages 2 and 3)
        client.modals = client.modals || {};

        client.modals[`edit_settings_modal_${server_id}_page_2`] = new client.discord.ModalBuilder()
          .setCustomId(`edit_settings_modal_${server_id}_page_2`)
          .setTitle('Edit Server Settings - Page 2/3')
          .addComponents(
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('npc_death_points')
                .setLabel('NPC Death Points')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.npc_death_points?.toString() || '0')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('player_kill_points')
                .setLabel('Player Kill Points')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.player_kill_points?.toString() || '0')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('player_death_points')
                .setLabel('Player Death Points')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.player_death_points?.toString() || '0')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('suicide_points')
                .setLabel('Suicide Points')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.suicide_points?.toString() || '0')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('hourly_kit_name')
                .setLabel('Hourly Kit Name')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.hourly_kit_name || '')
            )
          );

        client.modals[`edit_settings_modal_${server_id}_page_3`] = new client.discord.ModalBuilder()
          .setCustomId(`edit_settings_modal_${server_id}_page_3`)
          .setTitle('Edit Server Settings - Page 3/3')
          .addComponents(
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('vip_kit_name')
                .setLabel('VIP Kit Name')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.vip_kit_name || '')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('chat_logs_channel_id')
                .setLabel('Chat Logs Channel ID')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.chat_logs_channel_id || '')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('kill_feeds_channel_id')
                .setLabel('Kill Feeds Channel ID')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.kill_feeds_channel_id || '')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('vip_role_id')
                .setLabel('VIP Role ID')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.vip_role_id || '')
            ),
            new ActionRowBuilder().addComponents(
              new client.discord.TextInputBuilder()
                .setCustomId('linked_role_id')
                .setLabel('Linked Role ID')
                .setStyle(client.discord.TextInputStyle.Short)
                .setValue(server.linked_role_id || '')
            )
          );

        await interaction.showModal(modal);
      } else if (button.startsWith('refresh_settings_')) {
        const server_id = button.split('_')[2]; // Extract server ID from customId

      try {
        const db_server = await client.functions.get_server(client, server_id);
        const guild = await client.guilds.cache.get(db_server.guild_id); // Assuming you store guild_id in the server object
        const settingsChannelId = db_server.settings_channel_id; // Assuming this is stored in your server object

        // Acknowledge the button press to prevent interaction timeout
        await interaction.deferUpdate();

        // Fetch the settings channel
        try {
          const settingsChannel = await guild.channels.cache.get(
            settingsChannelId
          );
          if (!settingsChannel) {
            await client.functions.log(
              'warning',
              `\x1b[33;1m[${db_server.identifier}]\x1b[0m Settings channel not found with ID: ${settingsChannelId}`
            );
            return; // Exit early if the channel is not found
          }

          await client.functions.log(
            'debug',
            `\x1b[34;1m[${db_server.identifier}]\x1b[0m Fetching settings channel with ID: ${settingsChannelId}`
          );

          const settingsEmbed = await client.functions.create_settings_embed(
            client,
            db_server.identifier
          );
          const actionRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`edit_settings_${db_server.identifier}`)
              .setLabel('Edit')
              .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
              .setCustomId(`refresh_settings_${db_server.identifier}`)
              .setLabel('Refresh')
              .setStyle(ButtonStyle.Primary)
          );

          const messages = await settingsChannel.messages.fetch();
          const lastMessage = messages.find((msg) => msg.embeds.length > 0);

          if (lastMessage) {
            await client.functions.log(
              'debug',
              `\x1b[34;1m[${db_server.identifier}]\x1b[0m Updating existing settings embed message`
            );
            await lastMessage.edit({
              embeds: [settingsEmbed],
              components: [actionRow],
            });
          } else {
            await client.functions.log(
              'debug',
              `\x1b[34;1m[${db_server.identifier}]\x1b[0m Sending new settings embed message`
            );
            await settingsChannel.send({
              embeds: [settingsEmbed],
              components: [actionRow],
            });
          }
        } catch (error) {
          await client.functions.log(
            'error',
            `\x1b[31;1m[${db_server.identifier}]\x1b[0m Error handling the settings channel: ${error.message}`
          );
          console.error('Settings Channel Error:', error); // Detailed error for further debugging
        }
      } catch (error) {
        console.error('Error while refreshing settings:', error);
        await interaction.reply({
          content: 'An error occurred while refreshing settings.',
          ephemeral: true,
        });
      }
    } else if (interaction.isModalSubmit() && interaction.customId.startsWith('edit_settings_modal_')) {
      // Modal pagination and session data management
      // Modal customId: edit_settings_modal_<server_id>_page_<page>
      const modalIdParts = interaction.customId.split('_');
      const server_id = modalIdParts[3];
      const page = parseInt(modalIdParts[5], 10);
      client.sessionEdits = client.sessionEdits || {};
      client.sessionEdits[server_id] = client.sessionEdits[server_id] || {};
      const session = client.sessionEdits[server_id];

      // Collect modal fields for this page
      if (page === 1) {
        session.shop_channel_id = interaction.fields.getTextInputValue('shop_channel_id');
        session.settings_channel_id = interaction.fields.getTextInputValue('settings_channel_id');
        session.welcome_channel_id = interaction.fields.getTextInputValue('welcome_channel_id');
        session.rules_channel_id = interaction.fields.getTextInputValue('rules_channel_id');
        session.admin_role_id = interaction.fields.getTextInputValue('admin_role_id');
      } else if (page === 2) {
        session.npc_death_points = interaction.fields.getTextInputValue('npc_death_points');
        session.player_kill_points = interaction.fields.getTextInputValue('player_kill_points');
        session.player_death_points = interaction.fields.getTextInputValue('player_death_points');
        session.suicide_points = interaction.fields.getTextInputValue('suicide_points');
        session.hourly_kit_name = interaction.fields.getTextInputValue('hourly_kit_name');
      } else if (page === 3) {
        session.vip_kit_name = interaction.fields.getTextInputValue('vip_kit_name');
        session.chat_logs_channel_id = interaction.fields.getTextInputValue('chat_logs_channel_id');
        session.kill_feeds_channel_id = interaction.fields.getTextInputValue('kill_feeds_channel_id');
        session.vip_role_id = interaction.fields.getTextInputValue('vip_role_id');
        session.linked_role_id = interaction.fields.getTextInputValue('linked_role_id');
      }

      // After modal submit, show navigation buttons (Next Page, Save Changes)
      await interaction.reply({
        content: `✅ Page ${page} saved. What would you like to do next?`,
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`edit_settings_${server_id}_page_${page + 1}`)
              .setLabel('Next Page')
              .setStyle(ButtonStyle.Primary)
              .setDisabled(page >= 3),
            new ButtonBuilder()
              .setCustomId(`edit_settings_save_${server_id}`)
              .setLabel('Save Changes')
              .setStyle(ButtonStyle.Success)
          )
        ],
        ephemeral: true
      });
    }
    // Modal pagination navigation handlers
    else if (interaction.isButton() && interaction.customId.match(/^edit_settings_.+_page_\d+$/)) {
      // e.g., edit_settings_<server_id>_page_<page>
      const match = interaction.customId.match(/^edit_settings_(.+)_page_(\d+)$/);
      if (match) {
        const server_id = match[1];
        const page = parseInt(match[2], 10);
        client.modals = client.modals || {};
        const modal = client.modals[`edit_settings_modal_${server_id}_page_${page}`];
        if (modal) {
          await interaction.showModal(modal);
        } else {
          await interaction.reply({
            content: '❌ Could not load the requested settings page.',
            ephemeral: true,
          });
        }
      }
    }
    // Save all settings handler (finalize)
    else if (interaction.isButton() && interaction.customId.startsWith('edit_settings_save_')) {
      const server_id = interaction.customId.replace('edit_settings_save_', '');
      client.sessionEdits = client.sessionEdits || {};
      const session = client.sessionEdits[server_id];
      if (!session) {
        await interaction.reply({
          content: '❌ No session data found. Please start editing again.',
          ephemeral: true
        });
        return;
      }
      try {
        await client.database_connection.query(
          'UPDATE servers SET shop_channel_id = ?, settings_channel_id = ?, welcome_channel_id = ?, rules_channel_id = ?, admin_role_id = ?, npc_death_points = ?, player_kill_points = ?, player_death_points = ?, suicide_points = ?, hourly_kit_name = ?, vip_kit_name = ?, chat_logs_channel_id = ?, kill_feeds_channel_id = ?, vip_role_id = ?, linked_role_id = ? WHERE server_id = ?',
          [
            session.shop_channel_id,
            session.settings_channel_id,
            session.welcome_channel_id,
            session.rules_channel_id,
            session.admin_role_id,
            session.npc_death_points,
            session.player_kill_points,
            session.player_death_points,
            session.suicide_points,
            session.hourly_kit_name,
            session.vip_kit_name,
            session.chat_logs_channel_id,
            session.kill_feeds_channel_id,
            session.vip_role_id,
            session.linked_role_id,
            server_id
          ]
        );
        delete client.sessionEdits[server_id];
        await interaction.reply({
          content: '✅ All server settings saved!',
          ephemeral: true
        });
        // Optionally update the settings embed in the settings channel
        try {
          const db_server = await client.functions.get_server(client, server_id);
          const guild = await client.guilds.cache.get(db_server.guild_id);
          const settingsChannel = await guild.channels.cache.get(db_server.settings_channel_id);
          if (settingsChannel) {
            const settingsEmbed = await client.functions.create_settings_embed(client, db_server.identifier);
            const actionRow = new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId(`edit_settings_${db_server.identifier}`)
                .setLabel('Edit')
                .setStyle(ButtonStyle.Primary),
              new ButtonBuilder()
                .setCustomId(`refresh_settings_${db_server.identifier}`)
                .setLabel('Refresh')
                .setStyle(ButtonStyle.Primary)
            );

            const messages = await settingsChannel.messages.fetch();
            const lastMessage = messages.find(msg => msg.embeds.length > 0);

            if (lastMessage) {
              await lastMessage.edit({ embeds: [settingsEmbed], components: [actionRow] });
            } else {
              await settingsChannel.send({ embeds: [settingsEmbed], components: [actionRow] });
            }
          }
        } catch (err) {
          // Ignore embed update errors
        }
      } catch (error) {
        console.error('Error saving settings:', error);
        await interaction.reply({
          content: '❌ Failed to save server settings.',
          ephemeral: true
        });
      }
    }
  }
  }
};
