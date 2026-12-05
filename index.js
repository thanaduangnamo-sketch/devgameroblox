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

const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.status(200).send('Discord bot is running!');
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

function toFancyFont(text) {
  const normal = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const fancy  = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ';

  return text.split('').map(char => {
    const index = normal.indexOf(char);
    return index !== -1 ? fancy[index] : char;
  }).join('');
}

const commands = [
  new SlashCommandBuilder()
    .setName('createchannel')
    .setDescription('สร้างห้องใหม่พร้อมตกแต่งด้วยอักษรพิเศษ')
    .addStringOption(option =>
      option.setName('name')
        .setDescription('ชื่อห้องที่ต้องการสร้าง (เช่น general, chat)')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('emoji')
        .setDescription('อิโมจินำหน้าห้อง (ค่าเริ่มต้นคือ 💬)')
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

client.once('ready', async () => {
  console.log(`ออนไลน์แล้วในชื่อ ${client.user.tag}`);
  try {
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
    console.log('ลงทะเบียนคำสั่ง /createchannel เรียบร้อย');
  } catch (error) {
    console.error(error);
  }
});

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === 'createchannel') {
    const rawName = interaction.options.getString('name');
    const emoji = interaction.options.getString('emoji') || '💬';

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
        content: 'เกิดข้อผิดพลาด ไม่สามารถสร้างห้องได้ (เช็กสิทธิ์ Manage Channels ของบอท)',
        ephemeral: true
      });
    }
  }
});

client.login(TOKEN);

