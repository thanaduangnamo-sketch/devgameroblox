const express = require('express');
const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  PermissionFlagsBits,
  REST,
  Routes
} = require('discord.js');

const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.status(200).send('Discord role sorter bot is running!');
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
    .setName('sortroles')
    .setDescription('จัดเรียงลำดับบทบาทในเซิร์ฟเวอร์')
    .addStringOption(option =>
      option.setName('mode')
        .setDescription('เลือกรูปแบบการจัดเรียง')
        .setRequired(true)
        .addChoices(
          { name: 'เรียง ก-ฮ / A-Z (จากบนลงล่าง)', value: 'asc' },
          { name: 'เรียง ฮ-ก / Z-A (จากบนลงล่าง)', value: 'desc' },
          { name: 'ดันบอทขึ้นสูงสุดเท่าที่ทำได้', value: 'bots_top' }
        )
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

client.once('ready', async () => {
  console.log(`ออนไลน์แล้วในชื่อ ${client.user.tag}`);
  try {
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
    console.log('ลงทะเบียนคำสั่ง /sortroles เรียบร้อย');
  } catch (error) {
    console.error(error);
  }
});

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === 'sortroles') {
    await interaction.deferReply({ ephemeral: true });

    try {
      const mode = interaction.options.getString('mode');
      const me = interaction.guild.members.me;
      const botHighestPos = me.roles.highest.position;

      // กรองเฉพาะ Role ที่บอทสามารถจัดการได้ (อยู่ต่ำกว่า Role สูงสุดของบอท และไม่ใช่ @everyone)
      const editableRoles = interaction.guild.roles.cache
        .filter(role =>
          role.id !== interaction.guild.id &&
          role.position < botHighestPos &&
          !role.managed
        );

      if (editableRoles.size === 0) {
        return interaction.editReply('ไม่มีบทบาทที่บอทเลื่อนได้ (ตรวจสอบว่ายศของบอทอยู่สูงกว่าบทบาทที่ต้องการเรียงหรือยัง)');
      }

      const sorted = [...editableRoles.values()];

      if (mode === 'asc') {
        sorted.sort((a, b) => a.name.localeCompare(b.name, 'th', { sensitivity: 'base' }));
      } else if (mode === 'desc') {
        sorted.sort((a, b) => b.name.localeCompare(a.name, 'th', { sensitivity: 'base' }));
      } else if (mode === 'bots_top') {
        // ย้าย role ที่ผูกกับบอทไปไว้บนสุดของโซนที่บอทคุมได้
        sorted.sort((a, b) => {
          const aIsBot = a.tags && a.tags.botId ? 1 : 0;
          const bIsBot = b.tags && b.tags.botId ? 1 : 0;
          return bIsBot - aIsBot;
        });
      }

      // ใน Discord ตำแหน่ง (position) ยิ่งมาก ยิ่งอยู่ "ด้านบน" ของรายชื่อ
      const positions = [...editableRoles.values()]
        .map(r => r.position)
        .sort((a, b) => b - a);

      const updates = sorted.map((role, idx) => ({
        role: role.id,
        position: positions[idx]
      }));

      await interaction.guild.roles.setPositions(updates);

      await interaction.editReply(`จัดเรียงบทบาทเสร็จแล้ว (${updates.length} บทบาท)`);
    } catch (error) {
      console.error(error);
      await interaction.editReply('จัดเรียงไม่สำเร็จ ตรวจสอบสิทธิ์ Manage Roles และลำดับยศของบอทครับ');
    }
  }
});

client.login(TOKEN);
