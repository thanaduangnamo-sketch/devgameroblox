const express = require('express');
const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  EmbedBuilder,
  REST,
  Routes
} = require('discord.js');

// --- Web Server สำหรับ Render ---
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.status(200).send('Discord Captcha Verify Bot is running!');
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

// เก็บรหัสสุ่มชั่วคราวของผู้ใช้แต่ละคน (UserId -> Code)
const verifyCodes = new Map();

function generateCode(length = 5) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

const commands = [
  new SlashCommandBuilder()
    .setName('sendverify')
    .setDescription('ส่งข้อความและปุ่มยืนยันตัวตนในห้องนี้ (พร้อมระบบสุ่มรหัสกันบอท)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

client.once('ready', async () => {
  console.log(`ออนไลน์แล้วในชื่อ ${client.user.tag}`);
  try {
    // อัปเดตคำสั่งใหม่ (ลบคำสั่งเก่าออกอัตโนมัติ เหลือแค่ /sendverify)
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
    console.log('อัปเดตคำสั่ง /sendverify เรียบร้อย (ลบคำสั่งเก่าออกแล้ว)');
  } catch (error) {
    console.error(error);
  }
});

client.on('interactionCreate', async interaction => {
  // 1. คำสั่ง /sendverify สำหรับส่งกล่องยืนยันตัวตน
  if (interaction.isChatInputCommand() && interaction.commandName === 'sendverify') {
    const embed = new EmbedBuilder()
      .setTitle('🔐 ยืนยันตัวตนเข้าใช้งานเซิร์ฟเวอร์')
      .setDescription(
        'กดปุ่ม **ยืนยันตัวตน** ด้านล่าง แล้วกรอกรหัสที่ระบบสุ่มให้เพื่อยืนยันว่าไม่ใช่บอท\n' +
        'เมื่อยืนยันผ่านจะได้รับยศ `✅・ᴠᴇʀɪꜰɪᴇᴅ` และปลดล็อกห้องทั้งหมดทันที'
      )
      .setColor(0x2ecc71);

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('start_verify_btn')
        .setLabel('✅ ยืนยันตัวตน')
        .setStyle(ButtonStyle.Success)
    );

    await interaction.channel.send({ embeds: [embed], components: [row] });
    await interaction.reply({ content: 'ส่งกล่องยืนยันตัวตนเรียบร้อยแล้วครับ', ephemeral: true });
  }

  // 2. เมื่อสมาชิกกดปุ่ม "ยืนยันตัวตน" -> เด้งหน้าต่างกรอกรหัส Captcha
  if (interaction.isButton() && interaction.customId === 'start_verify_btn') {
    const verifiedRole = interaction.guild.roles.cache.find(r => r.name === '✅・ᴠᴇʀɪꜰɪᴇᴅ');
    if (verifiedRole && interaction.member.roles.cache.has(verifiedRole.id)) {
      return interaction.reply({
        content: 'คุณยืนยันตัวตนเรียบร้อยแล้วครับ',
        ephemeral: true
      });
    }

    const code = generateCode(5);
    verifyCodes.set(interaction.user.id, code);

    const modal = new ModalBuilder()
      .setCustomId('verify_captcha_modal')
      .setTitle(`รหัสยืนยันของคุณคือ: ${code}`);

    const codeInput = new TextInputBuilder()
      .setCustomId('captcha_input')
      .setLabel(`กรุณาพิมพ์รหัส "${code}" ด้านล่างให้ถูกต้อง`)
      .setPlaceholder('พิมพ์รหัสยืนยัน 5 ตัวอักษรที่นี่...')
      .setStyle(TextInputStyle.Short)
      .setMinLength(5)
      .setMaxLength(5)
      .setRequired(true);

    const actionRow = new ActionRowBuilder().addComponents(codeInput);
    modal.addComponents(actionRow);

    await interaction.showModal(modal);
  }

  // 3. ตรวจรหัสที่สมาชิกพิมพ์เข้ามา
  if (interaction.isModalSubmit() && interaction.customId === 'verify_captcha_modal') {
    const userInput = interaction.fields.getTextInputValue('captcha_input').trim().toUpperCase();
    const expectedCode = verifyCodes.get(interaction.user.id);

    if (!expectedCode) {
      return interaction.reply({
        content: 'รหัสหมดอายุ กรุณากดปุ่มยืนยันตัวตนใหม่อีกครั้งครับ',
        ephemeral: true
      });
    }

    if (userInput !== expectedCode) {
      verifyCodes.delete(interaction.user.id);
      return interaction.reply({
        content: `รหัสไม่ถูกต้อง! (รหัสที่ถูกคือ \`${expectedCode}\`) กรุณากดปุ่มเพื่อลองใหม่ครับ`,
        ephemeral: true
      });
    }

    // รหัสถูกต้อง -> ลบรหัสที่ใช้แล้วและมอบยศ
    verifyCodes.delete(interaction.user.id);

    try {
      let verifiedRole = interaction.guild.roles.cache.find(r => r.name === '✅・ᴠᴇʀɪꜰɪᴇᴅ');
      if (!verifiedRole) {
        verifiedRole = await interaction.guild.roles.create({
          name: '✅・ᴠᴇʀɪꜰɪᴇᴅ',
          color: 0x2ecc71,
          reason: 'สร้างยศยืนยันตัวตนอัตโนมัติ'
        });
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
