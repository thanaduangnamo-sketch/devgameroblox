const express = require('express');
const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  ChannelType,
  PermissionFlagsBits,
  REST,
  Routes
} = require('discord.js');

// --- Web Server สำหรับ Render ---
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.status(200).send('Roblox Course & Free Script Bot is running!');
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

// ฟังก์ชันแปลงตัวอักษรภาษาอังกฤษเป็นอักษรพิเศษ (Small Caps)
function toFancyFont(text) {
  const normal = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const fancy  = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ';

  return text.split('').map(char => {
    const index = normal.indexOf(char);
    return index !== -1 ? fancy[index] : char;
  }).join('');
}

// โครงสร้างห้องสำหรับเซิร์ฟเวอร์คอร์ส Roblox & แจกสคริปต์ฟรี
const serverTemplate = [
  {
    category: '『📢』・ɪɴꜰᴏʀᴍᴀᴛɪᴏɴ・ข้อมูลเซิร์ฟ',
    channels: [
      { name: '📜・ʀᴜʟᴇs・กฎระเบียบ', type: ChannelType.GuildText, readOnly: true },
      { name: '📣・ᴀɴɴᴏᴜɴᴄᴇᴍᴇɴᴛs・ประกาศ', type: ChannelType.GuildText, readOnly: true },
      { name: '✅・ᴠᴇʀɪꜰʏ・ยืนยันตัวตน', type: ChannelType.GuildText, readOnly: true }
    ]
  },
  {
    category: '『🎁』・ꜰʀᴇᴇ-sᴄʀɪᴘᴛs・แจกสคริปต์ฟรี',
    channels: [
      { name: '🔥・ꜰʀᴇᴇ-sᴄʀɪᴘᴛs・แจกสคริปต์ฟรี', type: ChannelType.GuildText, readOnly: true },
      { name: '⚙️・ᴇxᴇᴄᴜᴛᴏʀs・ตัวรันสคริปต์', type: ChannelType.GuildText, readOnly: true },
      { name: '🔑・ɢᴇᴛ-ᴋᴇʏ・รับคีย์ฟรี', type: ChannelType.GuildText, readOnly: true }
    ]
  },
  {
    category: '『🎓』・ʀᴏʙʟᴏx-ᴄᴏᴜʀsᴇ・คอร์สสอนทำสคริปต์',
    channels: [
      { name: '📚・ᴄᴏᴜʀsᴇ-ɪɴꜰᴏ・รายละเอียดคอร์ส', type: ChannelType.GuildText, readOnly: true },
      { name: '💻・ʟᴜᴀᴜ-ʙᴀsɪᴄs・พื้นฐาน-luau', type: ChannelType.GuildText, readOnly: true },
      { name: '🎨・ᴜɪ-ʟɪʙʀᴀʀʏ・สอนทำ-gui', type: ChannelType.GuildText, readOnly: true },
      { name: '❓・ᴀsᴋ-ʜᴇʟᴘ・ถามตอบแก้บั๊ก', type: ChannelType.GuildText, readOnly: false }
    ]
  },
  {
    category: '『💬』・ᴄᴏᴍᴍᴜɴɪᴛʏ・พูดคุยทั่วไป',
    channels: [
      { name: '💬・ɢᴇɴᴇʀᴀʟ-ᴄʜᴀᴛ・พูดคุยทั่วไป', type: ChannelType.GuildText, readOnly: false },
      { name: '🖼️・sʜᴏᴡᴄᴀsᴇ・อวดผลงานสคริปต์', type: ChannelType.GuildText, readOnly: false },
      { name: '🔊・ᴠᴏɪᴄᴇ-ᴄʜᴀᴛ・ห้องพูดคุย', type: ChannelType.GuildVoice, readOnly: false },
      { name: '🖥️・sᴄʀᴇᴇɴ-sʜᴀʀᴇ・แชร์จอเขียนโค้ด', type: ChannelType.GuildVoice, readOnly: false }
    ]
  }
];

const commands = [
  new SlashCommandBuilder()
    .setName('setupserver')
    .setDescription('สร้างหมวดหมู่และห้องทั้งหมดสำหรับคอร์ส Roblox + แจกสคริปต์ฟรี')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('createchannel')
    .setDescription('สร้างห้องเดี่ยวเพิ่มเติมพร้อมตกแต่งด้วยอักษรพิเศษ')
    .addStringOption(option =>
      option.setName('name')
        .setDescription('ชื่อห้อง (เช่น script-hub, update-log)')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('emoji')
        .setDescription('อิโมจินำหน้าห้อง (ค่าเริ่มต้นคือ 🚀)')
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

client.once('ready', async () => {
  console.log(`ออนไลน์แล้วในชื่อ ${client.user.tag}`);
  try {
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
    console.log('ลงทะเบียนคำสั่ง /setupserver และ /createchannel เรียบร้อย');
  } catch (error) {
    console.error(error);
  }
});

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;

  // คำสั่งสร้างเซิร์ฟเวอร์ครบชุด
  if (interaction.commandName === 'setupserver') {
    await interaction.deferReply({ ephemeral: true });

    try {
      const everyoneRole = interaction.guild.roles.everyone;
      let createdCount = 0;

      for (const group of serverTemplate) {
        const category = await interaction.guild.channels.create({
          name: group.category,
          type: ChannelType.GuildCategory
        });

        for (const ch of group.channels) {
          const permissionOverwrites = ch.readOnly
            ? [
                {
                  id: everyoneRole.id,
                  deny: [PermissionFlagsBits.SendMessages]
                }
              ]
            : [];

          await interaction.guild.channels.create({
            name: ch.name,
            type: ch.type,
            parent: category.id,
            permissionOverwrites
          });
          createdCount++;
        }
      }

      await interaction.editReply(`สร้างหมวดหมู่และห้องคอร์ส Roblox + แจกสคริปต์ฟรีเสร็จสมบูรณ์ (${createdCount} ห้อง)`);
    } catch (error) {
      console.error(error);
      await interaction.editReply('เกิดข้อผิดพลาดในการสร้างห้อง (ตรวจสอบว่าบอทมีสิทธิ์ Administrator หรือ Manage Channels)');
    }
  }

  // คำสั่งสร้างห้องเดี่ยว
  if (interaction.commandName === 'createchannel') {
    const rawName = interaction.options.getString('name');
    const emoji = interaction.options.getString('emoji') || '🚀';

    const formattedName = `${emoji}・${toFancyFont(rawName.trim().replace(/\s+/g, '-'))}`;

    try {
      const channel = await interaction.guild.channels.create({
        name: formattedName,
        type: ChannelType.GuildText,
        parent: interaction.channel.parentId
      });

      await interaction.reply({
        content: `สร้างห้องเรียบร้อยแล้ว: ${channel}`,
        ephemeral: true
      });
    } catch (error) {
      console.error(error);
      await interaction.reply({
        content: 'เกิดข้อผิดพลาด ไม่สามารถสร้างห้องได้',
        ephemeral: true
      });
    }
  }
});

client.login(TOKEN);
