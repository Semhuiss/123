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
// КАТЕГОРИИ И ЗАДАНИЯ
// ============================================

const CATEGORIES = [
  {
    id: 'kitchen',
    emoji: '🍽️',
    name: 'Кухня',
    tasks: [
      { id: 'dishes', emoji: '🍽️', name: 'Мытьё посуды', points: 10 },
      { id: 'kitchen_clean', emoji: '🧽', name: 'Уборка кухни', points: 15 },
      { id: 'cooking', emoji: '🍳', name: 'Приготовление еды', points: 20 },
      { id: 'fridge', emoji: '🧊', name: 'Разморозка холодильника', points: 25 },
    ],
  },
  {
    id: 'cleaning',
    emoji: '🧹',
    name: 'Уборка',
    tasks: [
      { id: 'vacuum', emoji: '🧹', name: 'Пылесосить', points: 15 },
      { id: 'floors', emoji: '🪣', name: 'Мытьё полов', points: 20 },
      { id: 'dust', emoji: '🪑', name: 'Протереть пыль', points: 10 },
      { id: 'bathroom', emoji: '🚿', name: 'Уборка ванной', points: 20 },
    ],
  },
  {
    id: 'laundry',
    emoji: '👕',
    name: 'Одежда',
    tasks: [
      { id: 'laundry', emoji: '👕', name: 'Стирка', points: 10 },
      { id: 'ironing', emoji: '👔', name: 'Глажка', points: 10 },
    ],
  },
  {
    id: 'shopping',
    emoji: '🛒',
    name: 'Покупки',
    tasks: [
      { id: 'shopping', emoji: '🛒', name: 'Поход в магазин', points: 15 },
    ],
  },
  {
    id: 'other',
    emoji: '📦',
    name: 'Прочее',
    tasks: [
      { id: 'trash', emoji: '🗑️', name: 'Вынос мусора', points: 5 },
      { id: 'plants', emoji: '🌱', name: 'Полив цветов', points: 5 },
      { id: 'bed', emoji: '🛏️', name: 'Заправить постель', points: 5 },
      { id: 'balcony', emoji: '🌅', name: 'Уборка балкона', points: 15 },
    ],
  },
];

// Плоский список всех заданий для быстрого поиска
const ALL_TASKS = {};
CATEGORIES.forEach(cat => {
  cat.tasks.forEach(task => {
    ALL_TASKS[task.id] = { ...task, categoryId: cat.id, categoryName: cat.name };
  });
});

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
    },
  };
}

function getTodayString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function checkNewDay(data) {
  const today = getTodayString();
  if (data.todayDate !== today) {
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

// Главное меню (кнопки внизу экрана)
const mainKeyboard = Markup.keyboard([
  ['🎲 Распределить задание'],
  ['📋 Задания на сегодня', '🏆 Статистика'],
]).resize();

// Кнопка "Назад"
const backKeyboard = Markup.inlineKeyboard([
  [Markup.button.callback('◀️ Назад', 'main_menu')],
]);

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

function checkAccess(ctx) {
  const userName = getUserName(ctx.from.id);
  if (!userName) {
    ctx.reply(
      `⛔ У вас нет доступа к этому боту!\n\n` +
      `Ваш Telegram ID: \`${ctx.from.id}\`\n\n` +
      `Добавьте этот ID в переменную USER1_ID или USER2_ID в настройках бота.`,
      { parse_mode: 'Markdown' }
    );
    return false;
  }
  return true;
}

// ============================================
// КОМАНДА /start
// ============================================

bot.start((ctx) => {
  if (!checkAccess(ctx)) return;

  const userName = getUserName(ctx.from.id);
  ctx.reply(
    `🏠 *Домашний Квест* 🏠\n\n` +
    `Добро пожаловать, ${getUserEmoji(ctx.from.id)} ${userName}!\n\n` +
    `Этот бот поможет вам справедливо распределять бытовые задачи.\n\n` +
    `Выберите действие:`,
    {
      parse_mode: 'Markdown',
      ...mainKeyboard,
    }
  );
});

// ============================================
// ГЛАВНОЕ МЕНЮ (Reply кнопки)
// ============================================

// Распределить задание — показываем категории
bot.hears('🎲 Распределить задание', (ctx) => {
  if (!checkAccess(ctx)) return;

  const buttons = CATEGORIES.map(cat => [
    Markup.button.callback(`${cat.emoji} ${cat.name}`, `category_${cat.id}`),
  ]);

  ctx.reply(
    `🎲 *Выберите категорию задания:*\n\n` +
    `В какой категории будем распределять?`,
    {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard(buttons),
    }
  );
});

// Задания на сегодня
bot.hears('📋 Задания на сегодня', (ctx) => {
  if (!checkAccess(ctx)) return;
  showTodayTasks(ctx);
});

// Статистика
bot.hears('🏆 Статистика', (ctx) => {
  if (!checkAccess(ctx)) return;
  showStats(ctx);
});

// ============================================
// INLINE CALLBACK — НАВИГАЦИЯ ПО МЕНЮ
// ============================================

// Возврат в главное меню
bot.action('main_menu', (ctx) => {
  if (!checkAccess(ctx)) return;
  ctx.answerCbQuery();
  ctx.deleteMessage().catch(() => {});
  ctx.reply(
    `🏠 *Главное меню*\n\nВыберите действие:`,
    {
      parse_mode: 'Markdown',
      ...mainKeyboard,
    }
  );
});

// Выбор категории — показываем задания
bot.action(/category_(\w+)/, (ctx) => {
  if (!checkAccess(ctx)) return;

  const categoryId = ctx.match[1];
  const category = CATEGORIES.find(c => c.id === categoryId);

  if (!category) {
    ctx.answerCbQuery('Категория не найдена!');
    return;
  }

  ctx.answerCbQuery();

  const buttons = category.tasks.map(task => [
    Markup.button.callback(
      `${task.emoji} ${task.name} (${task.points}⭐)`,
      `task_${task.id}`
    ),
  ]);

  buttons.push([Markup.button.callback('◀️ Назад к категориям', 'categories')]);

  ctx.editMessageText(
    `${category.emoji} *${category.name}*\n\n` +
    `Выберите задание:`,
    {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard(buttons),
    }
  );
});

// Назад к категориям
bot.action('categories', (ctx) => {
  if (!checkAccess(ctx)) return;
  ctx.answerCbQuery();

  const buttons = CATEGORIES.map(cat => [
    Markup.button.callback(`${cat.emoji} ${cat.name}`, `category_${cat.id}`),
  ]);

  ctx.editMessageText(
    `🎲 *Выберите категорию задания:*\n\n` +
    `В какой категории будем распределять?`,
    {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard(buttons),
    }
  );
});

// Выбор конкретного задания — бросаем жребий
bot.action(/task_(\w+)/, (ctx) => {
  if (!checkAccess(ctx)) return;

  const taskId = ctx.match[1];
  const task = ALL_TASKS[taskId];

  if (!task) {
    ctx.answerCbQuery('Задание не найдено!');
    return;
  }

  let data = loadData();
  data = checkNewDay(data);

  // Проверяем, не назначено ли уже это задание сегодня
  const alreadyAssigned = data.todayTasks.find(t => t.taskId === taskId && !t.completed);
  if (alreadyAssigned) {
    const assignedTo = getUserName(alreadyAssigned.assignedTo);
    const assignedEmoji = getUserEmoji(alreadyAssigned.assignedTo);
    ctx.answerCbQuery('⚠️ Это задание уже назначено!');
    ctx.reply(
      `⚠️ *${task.emoji} ${task.name}* уже назначено на сегодня!\n\n` +
      `Исполнитель: ${assignedEmoji} ${assignedTo}`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('🔄 Выбрать другое задание', `category_${task.categoryId}`)],
          [Markup.button.callback('◀️ Назад', 'main_menu')],
        ]),
      }
    );
    return;
  }

  // Случайный исполнитель
  const randomPlayer = Math.random() < 0.5 ? USER1_ID : USER2_ID;
  const playerName = getUserName(randomPlayer);
  const playerEmoji = getUserEmoji(randomPlayer);

  const rolledBy = getUserName(ctx.from.id);

  // Добавляем задание
  data.todayTasks.push({
    taskId: task.id,
    taskName: task.name,
    taskEmoji: task.emoji,
    points: task.points,
    assignedTo: randomPlayer,
    completed: false,
    assignedAt: new Date().toISOString(),
    rolledBy: ctx.from.id,
  });

  if (!data.totalAssigned[randomPlayer]) data.totalAssigned[randomPlayer] = 0;
  data.totalAssigned[randomPlayer]++;

  saveData(data);

  ctx.answerCbQuery('🎲 Жребий брошен!');

  ctx.editMessageText(
    `🎲 *ЖРЕБИЙ БРОШЕН!* 🎲\n\n` +
    `${task.emoji} *${task.name}*\n` +
    `⭐ Очки: ${task.points}\n\n` +
    `Выпалось: ${playerEmoji} *${playerName}*\n\n` +
    `_${rolledBy} распределяет задание_`,
    {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('🎲 Ещё задание', `category_${task.categoryId}`)],
        [Markup.button.callback('📋 Задания на сегодня', 'show_today')],
        [Markup.button.callback('◀️ Главное меню', 'main_menu')],
      ]),
    }
  );
});

// Показать задания на сегодня (из inline)
bot.action('show_today', (ctx) => {
  if (!checkAccess(ctx)) return;
  ctx.answerCbQuery();

  let data = loadData();
  data = checkNewDay(data);

  if (data.todayTasks.length === 0) {
    ctx.editMessageText(
      `📋 *Задания на сегодня*\n\n` +
      `Пока нет заданий.\n\n` +
      `Нажмите 🎲 "Распределить задание" чтобы начать!`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('🎲 Распределить задание', 'categories')],
          [Markup.button.callback('◀️ Главное меню', 'main_menu')],
        ]),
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

  // USER1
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

  // USER2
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

  const totalPoints1 = user1Tasks.filter(t => t.completed).reduce((sum, t) => sum + t.points, 0);
  const totalPoints2 = user2Tasks.filter(t => t.completed).reduce((sum, t) => sum + t.points, 0);

  message += `\n📊 *Итого за сегодня:*\n`;
  message += `${getUserEmoji(USER1_ID)} ${USER1_NAME}: ${totalPoints1}⭐\n`;
  message += `${getUserEmoji(USER2_ID)} ${USER2_NAME}: ${totalPoints2}⭐`;

  ctx.editMessageText(message, {
    parse_mode: 'Markdown',
    ...Markup.inlineKeyboard([
      [Markup.button.callback('✅ Отметить выполненное', 'complete_menu')],
      [Markup.button.callback('🎲 Ещё задание', 'categories')],
      [Markup.button.callback('◀️ Главное меню', 'main_menu')],
    ]),
  });
});

// ============================================
// ВЫПОЛНЕНИЕ ЗАДАНИЙ
// ============================================

// Меню выполнения заданий (inline)
bot.action('complete_menu', (ctx) => {
  if (!checkAccess(ctx)) return;
  ctx.answerCbQuery();

  let data = loadData();
  data = checkNewDay(data);

  const myTasks = data.todayTasks.filter(
    t => t.assignedTo === ctx.from.id && !t.completed
  );

  if (myTasks.length === 0) {
    ctx.editMessageText(
      `✨ У вас нет невыполненных заданий!\n\nОтличная работа! 🎉`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('📋 Задания на сегодня', 'show_today')],
          [Markup.button.callback('◀️ Главное меню', 'main_menu')],
        ]),
      }
    );
    return;
  }

  const buttons = myTasks.map((task, index) => [
    Markup.button.callback(
      `${task.taskEmoji} ${task.taskName} (${task.points}⭐)`,
      `do_complete_${task.taskId}`
    ),
  ]);

  buttons.push([Markup.button.callback('◀️ Назад', 'show_today')]);

  ctx.editMessageText(
    `✅ *Какое задание выполнено?*\n\nВыберите задание:`,
    {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard(buttons),
    }
  );
});

// Подтверждение выполнения задания
bot.action(/do_complete_(\w+)/, (ctx) => {
  if (!checkAccess(ctx)) return;

  const taskId = ctx.match[1];
  let data = loadData();

  const task = data.todayTasks.find(
    t => t.taskId === taskId && t.assignedTo === ctx.from.id && !t.completed
  );

  if (!task) {
    ctx.answerCbQuery('Задание не найдено!');
    return;
  }

  // Показываем подтверждение
  ctx.answerCbQuery();
  ctx.editMessageText(
    `Вы уверены что выполнили?\n\n` +
    `${task.taskEmoji} *${task.taskName}*\n` +
    `⭐ ${task.points} очков`,
    {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [
          Markup.button.callback('✅ Да, выполнено!', `confirm_complete_${taskId}`),
          Markup.button.callback('❌ Отмена', 'complete_menu'),
        ],
      ]),
    }
  );
});

// Подтверждение
bot.action(/confirm_complete_(\w+)/, (ctx) => {
  if (!checkAccess(ctx)) return;

  const taskId = ctx.match[1];
  let data = loadData();

  const task = data.todayTasks.find(
    t => t.taskId === taskId && t.assignedTo === ctx.from.id && !t.completed
  );

  if (!task) {
    ctx.answerCbQuery('Задание не найдено!');
    return;
  }

  task.completed = true;
  task.completedAt = new Date().toISOString();

  const userName = getUserName(ctx.from.id);
  if (!data.stats[ctx.from.id]) {
    data.stats[ctx.from.id] = { name: userName, points: 0, completed: 0 };
  }
  data.stats[ctx.from.id].points += task.points;
  data.stats[ctx.from.id].completed += 1;

  saveData(data);

  ctx.answerCbQuery('🎉 Задание выполнено!');

  ctx.editMessageText(
    `🎉 *Отлично!* ${getUserEmoji(ctx.from.id)} ${userName}\n\n` +
    `${task.taskEmoji} *${task.taskName}* — выполнено!\n` +
    `+${task.points}⭐ очков!\n\n` +
    `Всего очков: ${data.stats[ctx.from.id].points}⭐`,
    {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('📋 Задания на сегодня', 'show_today')],
        [Markup.button.callback('✅ Ещё задание', 'complete_menu')],
        [Markup.button.callback('◀️ Главное меню', 'main_menu')],
      ]),
    }
  );
});

// ============================================
// СТАТИСТИКА
// ============================================

function showStats(ctx) {
  let data = loadData();

  const user1Stats = data.stats[USER1_ID] || { name: USER1_NAME, points: 0, completed: 0 };
  const user2Stats = data.stats[USER2_ID] || { name: USER2_NAME, points: 0, completed: 0 };

  const user1Assigned = data.totalAssigned[USER1_ID] || 0;
  const user2Assigned = data.totalAssigned[USER2_ID] || 0;

  let leaderMessage = '';
  if (user1Stats.points > user2Stats.points) {
    leaderMessage = `\n👑 Лидер: ${getUserEmoji(USER1_ID)} ${USER1_NAME}!`;
  } else if (user2Stats.points > user1Stats.points) {
    leaderMessage = `\n👑 Лидер: ${getUserEmoji(USER2_ID)} ${USER2_NAME}!`;
  } else if (user1Stats.points > 0) {
    leaderMessage = `\n🤝 Ничья!`;
  }

  const message =
    `🏆 *СТАТИСТИКА* 🏆\n\n` +
    `${getUserEmoji(USER1_ID)} *${USER1_NAME}:*\n` +
    `  ⭐ Очки: ${user1Stats.points}\n` +
    `  ✅ Выполнено заданий: ${user1Stats.completed}\n` +
    `  🎲 Получено заданий: ${user1Assigned}\n\n` +
    `${getUserEmoji(USER2_ID)} *${USER2_NAME}:*\n` +
    `  ⭐ Очки: ${user2Stats.points}\n` +
    `  ✅ Выполнено заданий: ${user2Stats.completed}\n` +
    `  🎲 Получено заданий: ${user2Assigned}\n` +
    leaderMessage;

  // Если вызвано из inline — редактируем, если из reply — отправляем новое
  if (ctx.callbackQuery) {
    ctx.answerCbQuery();
    ctx.editMessageText(message, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('🔄 Обновить', 'show_stats')],
        [Markup.button.callback('◀️ Главное меню', 'main_menu')],
      ]),
    });
  } else {
    ctx.reply(message, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('🔄 Обновить', 'show_stats')],
        [Markup.button.callback('◀️ Главное меню', 'main_menu')],
      ]),
    });
  }
}

// Обновить статистику (inline)
bot.action('show_stats', (ctx) => {
  if (!checkAccess(ctx)) return;
  showStats(ctx);
});

// ============================================
// ПОКАЗАТЬ ЗАДАНИЯ НА СЕГОДНЯ (reply кнопка)
// ============================================

function showTodayTasks(ctx) {
  let data = loadData();
  data = checkNewDay(data);

  if (data.todayTasks.length === 0) {
    ctx.reply(
      `📋 *Задания на сегодня*\n\n` +
      `Пока нет заданий.\n\n` +
      `Нажмите 🎲 "Распределить задание" чтобы начать!`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('🎲 Распределить задание', 'categories')],
        ]),
      }
    );
    return;
  }

  const tasksByUser = {};
  data.todayTasks.forEach(task => {
    if (!tasksByUser[task.assignedTo]) {
      tasksByUser[task.assignedTo] = [];
    }
    tasksByUser[task.assignedTo].push(task);
  });

  let message = `📋 *Задания на сегодня* 📋\n\n`;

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

  const totalPoints1 = user1Tasks.filter(t => t.completed).reduce((sum, t) => sum + t.points, 0);
  const totalPoints2 = user2Tasks.filter(t => t.completed).reduce((sum, t) => sum + t.points, 0);

  message += `\n📊 *Итого за сегодня:*\n`;
  message += `${getUserEmoji(USER1_ID)} ${USER1_NAME}: ${totalPoints1}⭐\n`;
  message += `${getUserEmoji(USER2_ID)} ${USER2_NAME}: ${totalPoints2}⭐`;

  ctx.reply(message, {
    parse_mode: 'Markdown',
    ...Markup.inlineKeyboard([
      [Markup.button.callback('✅ Отметить выполненное', 'complete_menu')],
      [Markup.button.callback('🎲 Ещё задание', 'categories')],
      [Markup.button.callback('◀️ Главное меню', 'main_menu')],
    ]),
  });
}

// ============================================
// НЕИЗВЕСТНЫЕ СООБЩЕНИЯ
// ============================================

bot.on('text', (ctx) => {
  if (!checkAccess(ctx)) return;
  ctx.reply(
    `🤔 Не понимаю. Используйте кнопки ниже!`,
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

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
