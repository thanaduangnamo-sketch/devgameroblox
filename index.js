const express = require('express');
const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  REST,
  Routes
} = require('discord.js');

// --- Web Server สำหรับ Render ---
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.status(200).send('Roblox Studio Bot is running!');
});

app.listen(PORT, () => {
  console.log(`HTTP server listening on port ${PORT}`);
});

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

if (!TOKEN || !CLIENT_ID) {
  console.error('ยังไม่ได้ตั้งค่า DISCORD_TOKEN หรือ CLIENT_ID ใน Render');
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const commands = [
  new SlashCommandBuilder()
    .setName('rebuild')
    .setDescription('ลบห้องเก่าทั้งหมด แล้วสร้างห้องใหม่สำหรับ Roblox Studio + แจกสคริปต์')
    .addStringOption(option =>
      option.setName('confirm')
        .setDescription('พิมพ์คำว่า YES เพื่อยืนยันการลบห้องเก่าทั้งหมด')
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

client.once('ready', async () => {
  console.log(`ออนไลน์แล้วในชื่อ ${client.user.tag}`);
  try {
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
    console.log('ลงทะเบียนคำสั่ง /rebuild เรียบร้อย');
  } catch (error) {
    console.error(error);
  }
});

client.on('interactionCreate', async interaction => {
  // 1. จัดการคำสั่ง /rebuild (ลบเก่า + สร้างใหม่)
  if (interaction.isChatInputCommand() && interaction.commandName === 'rebuild') {
    const confirmText = interaction.options.getString('confirm');

    if (confirmText !== 'YES') {
      return interaction.reply({
        content: 'ยกเลิกคำสั่ง: กรุณาพิมพ์ `YES` (ตัวพิมพ์ใหญ่ทั้งหมด) ในช่อง confirm เพื่อยืนยัน',
        ephemeral: true
      });
    }

    const guild = interaction.guild;
    const everyone = guild.roles.everyone;

    try {
      // สร้างห้องชั่วคราวไว้แจ้งสถานะก่อนลบห้องอื่น
      const tempChannel = await guild.channels.create({
        name: '⏳・กำลังรีเซ็ตห้อง',
        type: ChannelType.GuildText
      });

      await interaction.reply({
        content: 'กำลังลบห้องเก่าทั้งหมดและสร้างห้องใหม่ กรุณารอสักครู่...',
        ephemeral: true
      });

      // ลบห้องเก่าทั้งหมด (ยกเว้นห้องชั่วคราว)
      const channelsToDelete = guild.channels.cache.filter(ch => ch.id !== tempChannel.id);
      for (const [, ch] of channelsToDelete) {
        try {
          await ch.delete();
        } catch (err) {
          console.error(`ลบห้อง ${ch.name} ไม่ได้:`, err.message);
        }
      }

      // หาหรือสร้างยศ Verified
      let verifiedRole = guild.roles.cache.find(r => r.name === '✅・ᴠᴇʀɪꜰɪᴇᴅ');
      if (!verifiedRole) {
        verifiedRole = await guild.roles.create({
          name: '✅・ᴠᴇʀɪꜰɪᴇᴅ',
          color: 0x2ecc71,
          reason: 'สร้างยศยืนยันตัวตนอัตโนมัติ'
        });
      }

      // สร้างหมวดหมู่ยืนยันตัวตน
      const verifyCategory = await guild.channels.create({
        name: '『🔐』・ᴠᴇʀɪꜰʏ',
        type: ChannelType.GuildCategory,
        permissionOverwrites: [
          {
            id: everyone.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
            deny: [PermissionFlagsBits.SendMessages]
          },
          {
            id: verifiedRole.id,
            deny: [PermissionFlagsBits.ViewChannel]
          }
        ]
      });

      const verifyChannel = await guild.channels.create({
        name: '✅・ยืนยันตัวตน',
        type: ChannelType.GuildText,
        parent: verifyCategory.id
      });

      // ส่งข้อความพร้อมปุ่มกดยืนยันตัวตน
      const embed = new EmbedBuilder()
        .setTitle('🔐 ยืนยันตัวตนเข้าใช้งานเซิร์ฟเวอร์')
        .setDescription('กดปุ่ม **ยืนยันตัวตน** ด้านล่างเพื่อรับยศและปลดล็อกห้องแจกสคริปต์ + ห้องพูดคุย')
        .setColor(0x2ecc71);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('verify_btn')
          .setLabel('✅ ยืนยันตัวตน')
          .setStyle(ButtonStyle.Success)
      );

      await verifyChannel.send({ embeds: [embed], components: [row] });

      // สร้างหมวดหมู่หลัก (ล็อกไม่ให้คนยังไม่ยืนยันมองเห็น)
      const mainCategory = await guild.channels.create({
        name: '『⚡』・ʀᴏʙʟᴏx-sᴛᴜᴅɪᴏ',
        type: ChannelType.GuildCategory,
        permissionOverwrites: [
          {
            id: everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
          },
          {
            id: verifiedRole.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory]
          }
        ]
      });

      // ห้องแจกสคริปต์ Roblox Studio (ล็อกไม่ให้คนทั่วไปพิมพ์แทรก)
      await guild.channels.create({
        name: '📦・แจกสคริปต์-studio',
        type: ChannelType.GuildText,
        parent: mainCategory.id,
        permissionOverwrites: [
          {
            id: everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
          },
          {
            id: verifiedRole.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
            deny: [PermissionFlagsBits.SendMessages]
          }
        ]
      });

      // ห้องพูดคุยเรื่องสคริปต์
      await guild.channels.create({
        name: '🛠️・คุยเรื่องสคริปต์',
        type: ChannelType.GuildText,
        parent: mainCategory.id,
        permissionOverwrites: [
          {
            id: everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
          },
          {
            id: verifiedRole.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
          }
        ]
      });

      // ห้องพูดคุยทั่วไป
      await guild.channels.create({
        name: '💬・พูดคุยทั่วไป',
        type: ChannelType.GuildText,
        parent: mainCategory.id,
        permissionOverwrites: [
          {
            id: everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
          },
          {
            id: verifiedRole.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
          }
        ]
      });

      // ลบห้องชั่วคราวทิ้งเมื่อสร้างเสร็จ
      await tempChannel.delete();
    } catch (error) {
      console.error('เกิดข้อผิดพลาดระหว่าง rebuild:', error);
    }
  }

  // 2. จัดการปุ่มกดยืนยันตัวตน
  if (interaction.isButton() && interaction.customId === 'verify_btn') {
    try {
      const verifiedRole = interaction.guild.roles.cache.find(r => r.name === '✅・ᴠᴇʀɪꜰɪᴇᴅ');
      if (!verifiedRole) {
        return interaction.reply({ content: 'ไม่พบยศยืนยันตัวตน กรุณาแจ้งแอดมิน', ephemeral: true });
      }

      if (interaction.member.roles.cache.has(verifiedRole.id)) {
        return interaction.reply({ content: 'คุณยืนยันตัวตนเรียบร้อยแล้วครับ', ephemeral: true });
      }

      await interaction.member.roles.add(verifiedRole);
      await interaction.reply({
        content: 'ยืนยันตัวตนสำเร็จ! ปลดล็อกห้องทั้งหมดเรียบร้อยแล้วครับ',
        ephemeral: true
      });
    } catch (error) {
      console.error(error);
      await interaction.reply({
        content: 'ไม่สามารถให้ยศได้ (ตรวจสอบว่ายศของบอทอยู่สูงกว่ายศ ✅・ᴠᴇʀɪꜰɪᴇᴅ หรือยัง)',
        ephemeral: true
      });
    }
  }
});

client.login(TOKEN);
