require('dotenv').config();
const { Telegraf, Markup } = require('telegraf');
const fs = require('fs');
const path = require('path');

// ============================================
// КОНФИГУРАЦИЯ
// ============================================

const BOT_TOKEN = process.env.BOT_TOKEN;
const USER1_ID = Number(process.env.USER1_ID);
const USER2_ID = Number(process.env.USER2_ID);
const USER1_NAME = process.env.USER1_NAME || 'Игрок 1';
const USER2_NAME = process.env.USER2_NAME || 'Игрок 2';

const DATA_FILE = path.join(__dirname, 'data.json');

// ============================================
// БЫТОВЫЕ ЗАДАНИЯ
// ============================================

const TASKS = [
  { id: 'dishes', emoji: '🍽️', name: 'Мытьё посуды', points: 10 },
  { id: 'kitchen', emoji: '🧹', name: 'Уборка кухни', points: 15 },
  { id: 'bathroom', emoji: '🚿', name: 'Уборка ванной', points: 20 },
  { id: 'trash', emoji: '🗑️', name: 'Вынос мусора', points: 5 },
  { id: 'cooking', emoji: '🍳', name: 'Приготовление еды', points: 20 },
  { id: 'laundry', emoji: '👕', name: 'Стирка', points: 10 },
  { id: 'shopping', emoji: '🛒', name: 'Поход в магазин', points: 15 },
  { id: 'vacuum', emoji: '🧹', name: 'Пылесосить', points: 15 },
  { id: 'floors', emoji: '🪣', name: 'Мытьё полов', points: 20 },
  { id: 'plants', emoji: '🌱', name: 'Полив цветов', points: 5 },
  { id: 'bed', emoji: '🛏️', name: 'Заправить постель', points: 5 },
  { id: 'table', emoji: '🪑', name: 'Протереть пыль', points: 10 },
  { id: 'balcony', emoji: '🌅', name: 'Уборка балкона', points: 15 },
  { id: 'fridge', emoji: '🧊', name: 'Разморозка холодильника', points: 25 },
  { id: 'ironing', emoji: '👔', name: 'Глажка', points: 10 },
];

// ============================================
// ХРАНИЛИЩЕ ДАННЫХ
// ============================================

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Ошибка загрузки данных:', e);
  }
  return getDefaultData();
}

function saveData(data) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (e) {
    console.error('Ошибка сохранения данных:', e);
  }
}

function getDefaultData() {
  return {
    todayTasks: [],
    todayDate: '',
    stats: {
      [USER1_ID]: { name: USER1_NAME, points: 0, completed: 0 },
      [USER2_ID]: { name: USER2_NAME, points: 0, completed: 0 },
    },
    totalAssigned: {
      [USER1_ID]: 0,
      [USER2_ID]: 0,
    }
  };
}

function getTodayString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function checkNewDay(data) {
  const today = getTodayString();
  if (data.todayDate !== today) {
    // Новый день - переносим невыполненные задания вчерашнего дня
    if (data.todayTasks.length > 0 && data.todayDate !== '') {
      console.log(`Новый день! Переносим задания с ${data.todayDate} на ${today}`);
    }
    data.todayTasks = [];
    data.todayDate = today;
    saveData(data);
  }
  return data;
}

// ============================================
// ИНИЦИАЛИЗАЦИЯ БОТА
// ============================================

const bot = new Telegraf(BOT_TOKEN);

// Главное меню
const mainKeyboard = Markup.keyboard([
  ['🎲 Бросить жребий', '📋 Задания на сегодня'],
  ['✅ Выполнено', '🏆 Статистика'],
]).resize();

// Получаем имя пользователя по ID
function getUserName(userId) {
  if (userId === USER1_ID) return USER1_NAME;
  if (userId === USER2_ID) return USER2_NAME;
  return null;
}

function getUserEmoji(userId) {
  if (userId === USER1_ID) return '👦';
  if (userId === USER2_ID) return '👧';
  return '👤';
}

function getOpponentId(userId) {
  if (userId === USER1_ID) return USER2_ID;
  if (userId === USER2_ID) return USER1_ID;
  return null;
}

// ============================================
// ОБРАБОТЧИКИ КОМАНД
// ============================================

// Стартовая команда
bot.start((ctx) => {
  const userName = getUserName(ctx.from.id);
  if (!userName) {
    ctx.reply('⛔ У вас нет доступа к этому боту!');
    return;
  }

  ctx.reply(
    `🏠 *Домашний Квест* 🏠\n\n` +
    `Добро пожаловать, ${getUserEmoji(ctx.from.id)} ${userName}!\n\n` +
    `Этот бот поможет вам справедливо распределять бытовые задачи.\n\n` +
    `Используйте кнопки ниже для управления:`,
    {
      parse_mode: 'Markdown',
      ...mainKeyboard,
    }
  );
});

// Обработка "Бросить жребий"
bot.hears('🎲 Бросить жребий', (ctx) => {
  const userId = ctx.from.id;
  const userName = getUserName(userId);
  if (!userName) return;

  let data = loadData();
  data = checkNewDay(data);

  // Выбираем случайное задание которое ещё не назначено сегодня
  const assignedIds = data.todayTasks.map(t => t.taskId);
  const availableTasks = TASKS.filter(t => !assignedIds.includes(t.id));

  if (availableTasks.length === 0) {
    ctx.reply(
      `🎉 Все задания на сегодня уже распределены!\n\n` +
      `Используйте 📋 "Задания на сегодня" чтобы увидеть их.`,
      mainKeyboard
    );
    return;
  }

  // Случайное задание
  const randomTask = availableTasks[Math.floor(Math.random() * availableTasks.length)];

  // Случайный исполнитель
  const randomPlayer = Math.random() < 0.5 ? USER1_ID : USER2_ID;
  const playerName = getUserName(randomPlayer);
  const playerEmoji = getUserEmoji(randomPlayer);

  // Добавляем задание
  data.todayTasks.push({
    taskId: randomTask.id,
    taskName: randomTask.name,
    taskEmoji: randomTask.emoji,
    points: randomTask.points,
    assignedTo: randomPlayer,
    completed: false,
    assignedAt: new Date().toISOString(),
    rolledBy: userId,
  });

  // Обновляем счётчик назначений
  if (!data.totalAssigned[randomPlayer]) data.totalAssigned[randomPlayer] = 0;
  data.totalAssigned[randomPlayer]++;

  saveData(data);

  ctx.reply(
    `🎲 *ЖРЕБИЙ БРОШЕН!* 🎲\n\n` +
    `${randomTask.emoji} *${randomTask.name}*\n` +
    `⭐ Очки: ${randomTask.points}\n\n` +
    `Выпало: ${playerEmoji} *${playerName}*\n\n` +
    `_${userName} бросает жребий..._`,
    {
      parse_mode: 'Markdown',
      ...mainKeyboard,
    }
  );
});

// Обработка "Задания на сегодня"
bot.hears('📋 Задания на сегодня', (ctx) => {
  const userId = ctx.from.id;
  const userName = getUserName(userId);
  if (!userName) return;

  let data = loadData();
  data = checkNewDay(data);

  if (data.todayTasks.length === 0) {
    ctx.reply(
      `📋 *Задания на сегодня*\n\n` +
      `Пока нет заданий на сегодня.\n\n` +
      `Нажмите 🎲 "Бросить жребий" чтобы получить задание!`,
      {
        parse_mode: 'Markdown',
        ...mainKeyboard,
      }
    );
    return;
  }

  // Группируем по исполнителю
  const tasksByUser = {};
  data.todayTasks.forEach(task => {
    if (!tasksByUser[task.assignedTo]) {
      tasksByUser[task.assignedTo] = [];
    }
    tasksByUser[task.assignedTo].push(task);
  });

  let message = `📋 *Задания на сегодня* 📋\n\n`;

  // Задания для USER1
  const user1Tasks = tasksByUser[USER1_ID] || [];
  message += `${getUserEmoji(USER1_ID)} *${USER1_NAME}:*\n`;
  if (user1Tasks.length === 0) {
    message += `  ✨ Свободен!\n`;
  } else {
    user1Tasks.forEach(task => {
      const status = task.completed ? '✅' : '⏳';
      message += `  ${status} ${task.taskEmoji} ${task.taskName} (${task.points}⭐)\n`;
    });
  }

  message += `\n`;

  // Задания для USER2
  const user2Tasks = tasksByUser[USER2_ID] || [];
  message += `${getUserEmoji(USER2_ID)} *${USER2_NAME}:*\n`;
  if (user2Tasks.length === 0) {
    message += `  ✨ Свободен!\n`;
  } else {
    user2Tasks.forEach(task => {
      const status = task.completed ? '✅' : '⏳';
      message += `  ${status} ${task.taskEmoji} ${task.taskName} (${task.points}⭐)\n`;
    });
  }

  // Итого
  const totalPoints1 = user1Tasks.filter(t => t.completed).reduce((sum, t) => sum + t.points, 0);
  const totalPoints2 = user2Tasks.filter(t => t.completed).reduce((sum, t) => sum + t.points, 0);

  message += `\n📊 *Итого за сегодня:*\n`;
  message += `${getUserEmoji(USER1_ID)} ${USER1_NAME}: ${totalPoints1}⭐\n`;
  message += `${getUserEmoji(USER2_ID)} ${USER2_NAME}: ${totalPoints2}⭐\n`;

  ctx.reply(message, {
    parse_mode: 'Markdown',
    ...mainKeyboard,
  });
});

// Обработка "Выполнено"
bot.hears('✅ Выполнено', (ctx) => {
  const userId = ctx.from.id;
  const userName = getUserName(userId);
  if (!userName) return;

  let data = loadData();
  data = checkNewDay(data);

  // Находим невыполненные задания этого пользователя
  const myTasks = data.todayTasks.filter(
    t => t.assignedTo === userId && !t.completed
  );

  if (myTasks.length === 0) {
    ctx.reply(
      `✨ У вас нет невыполненных заданий на сегодня!\n\n` +
      `Отличная работа! 🎉`,
      mainKeyboard
    );
    return;
  }

  // Создаём inline клавиатуру для выбора задания
  const buttons = myTasks.map((task, index) => [
    Markup.button.callback(
      `${task.taskEmoji} ${task.taskName} (${task.points}⭐)`,
      `complete_${index}`
    ),
  ]);

  ctx.reply(
    `✅ *Какое задание выполнено?*\n\n` +
    `Выберите задание:`,
    {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard(buttons),
    }
  );
});

// Обработка выбора задания для выполнения
bot.action(/complete_(\d+)/, (ctx) => {
  const userId = ctx.from.id;
  const userName = getUserName(userId);
  if (!userName) return;

  const index = parseInt(ctx.match[1]);

  let data = loadData();

  // Находим невыполненные задания пользователя
  const myTasks = data.todayTasks.filter(
    t => t.assignedTo === userId && !t.completed
  );

  if (index >= myTasks.length) {
    ctx.answerCbQuery('Задание не найдено!');
    return;
  }

  const task = myTasks[index];
  task.completed = true;
  task.completedAt = new Date().toISOString();

  // Начисляем очки
  if (!data.stats[userId]) {
    data.stats[userId] = { name: userName, points: 0, completed: 0 };
  }
  data.stats[userId].points += task.points;
  data.stats[userId].completed += 1;

  saveData(data);

  ctx.answerCbQuery('✅ Задание выполнено!');

  ctx.reply(
    `🎉 *Отлично!* ${getUserEmoji(userId)} ${userName}\n\n` +
    `${task.taskEmoji} *${task.taskName}* — выполнено!\n` +
    `+${task.points}⭐ очков!\n\n` +
    `Всего очков: ${data.stats[userId].points}⭐`,
    {
      parse_mode: 'Markdown',
      ...mainKeyboard,
    }
  );
});

// Обработка "Статистика"
bot.hears('🏆 Статистика', (ctx) => {
  const userId = ctx.from.id;
  const userName = getUserName(userId);
  if (!userName) return;

  let data = loadData();

  const user1Stats = data.stats[USER1_ID] || { name: USER1_NAME, points: 0, completed: 0 };
  const user2Stats = data.stats[USER2_ID] || { name: USER2_NAME, points: 0, completed: 0 };

  const user1Assigned = data.totalAssigned[USER1_ID] || 0;
  const user2Assigned = data.totalAssigned[USER2_ID] || 0;

  // Определяем лидера
  let leaderMessage = '';
  if (user1Stats.points > user2Stats.points) {
    leaderMessage = `\n👑 Лидер: ${getUserEmoji(USER1_ID)} ${USER1_NAME}!`;
  } else if (user2Stats.points > user1Stats.points) {
    leaderMessage = `\n👑 Лидер: ${getUserEmoji(USER2_ID)} ${USER2_NAME}!`;
  } else if (user1Stats.points > 0) {
    leaderMessage = `\n🤝 Ничья!`;
  }

  ctx.reply(
    `🏆 *СТАТИСТИКА* 🏆\n\n` +
    `${getUserEmoji(USER1_ID)} *${USER1_NAME}:*\n` +
    `  ⭐ Очки: ${user1Stats.points}\n` +
    `  ✅ Выполнено заданий: ${user1Stats.completed}\n` +
    `  🎲 Получено заданий: ${user1Assigned}\n\n` +
    `${getUserEmoji(USER2_ID)} *${USER2_NAME}:*\n` +
    `  ⭐ Очки: ${user2Stats.points}\n` +
    `  ✅ Выполнено заданий: ${user2Stats.completed}\n` +
    `  🎲 Получено заданий: ${user2Assigned}\n` +
    leaderMessage,
    {
      parse_mode: 'Markdown',
      ...mainKeyboard,
    }
  );
});

// Обработка неизвестных сообщений
bot.on('text', (ctx) => {
  const userName = getUserName(ctx.from.id);
  if (!userName) {
    ctx.reply('⛔ У вас нет доступа к этому боту!');
    return;
  }
  ctx.reply(
    `🤔 Не понимаю команду. Используйте кнопки ниже!`,
    mainKeyboard
  );
});

// ============================================
// ЗАПУСК
// ============================================

console.log('🤖 Бот запускается...');
console.log(`👦 Пользователь 1: ${USER1_NAME} (ID: ${USER1_ID})`);
console.log(`👧 Пользователь 2: ${USER2_NAME} (ID: ${USER2_ID})`);

bot.launch().then(() => {
  console.log('✅ Бот успешно запущен!');
}).catch((err) => {
  console.error('❌ Ошибка запуска бота:', err);
});

// Остановка бота при завершении
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
