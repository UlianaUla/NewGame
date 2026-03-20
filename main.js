
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
//элементы интерфейса
const fuelElement = document.getElementById('fuelValue'); //топливо
const timeElement = document.getElementById('timeValue'); //время
const fuelFill = document.getElementById('fuelFill'); //полоса топлива
const finalTimeElement = document.getElementById('finalTime'); //финальное время


canvas.width = 400;
canvas.height = 600;

// Переменные
let gameRunning = false;
let gameTime = 0;
let fuel = 100;
let maxFuel = 100;
let speed = 4;              // Скорость фона 
let baseSpeed = 4;
let timer = null;
let frameCount = 0;        // Счёт кадров
let minutes = 0;           //игровые минуты
let seconds = 0;           //игровые секунды

// Скорость
let speedValue = 60;         // Скорость в км/ч
let baseSpeedValue = 60;
let maxSpeedValue = 180;
let speedBoostActive = false; // shift

// Полиция
let policeState = 'none';    // нет полиции, предуспреждение, погоня, обгон
let policeCar = null;
let policeWarningTimer = 0; //Таймер предупреждения о повышении
let policeSpawnTimer = 0;   //Таймер появления полиции
let policeEvadeKeys = [];   // Массив кнопок для обгона
let policeEvadeCurrentKey = 0; //Индекс текущей нажатой кнопки
let policeEvadeTimer = 0;      //Таймер режима обгона
let policeEvadeSuccess = false; //Успех обгона

// Штрафы
let fineAmount = 0;

// Объекты
let roads = [];
let objects = [];
let player = 0;

// Рекорды
let records = JSON.parse(localStorage.getItem('raceRecords')) || [];
// Классы объектов
class Road {
    constructor(image, y) {
        this.x = 0;
        this.y = y;
        this.image = new Image();
        this.imageLoaded = false;
        this.image.src = image + '?v=' + Date.now(); //чтобы браузер не копил кэш
        
        this.image.onload = () => {
            this.imageLoaded = true;
        };
    }
    // Сдвиг дороги вниз со скоростью игры
    Update(road) {
        this.y += speed;
        
        if (this.y > canvas.height) {
            this.y = road.y - 600;
        }
    }
}

class GameObject {
    constructor(image, x, y, type = 'enemy', rotation = 0) {
        this.x = x;
        this.y = y;
        this.type = type; 
        this.width = type === 'truck' ? 50 : 40;
        this.height = 60;
        this.dead = false; //удаление объекта
        this.rotation = rotation;
        
        this.image = new Image();
        this.imageLoaded = false;
        this.image.src = image + '?v=' + Date.now();
        
        this.image.onload = () => {
            this.imageLoaded = true;
        };
    }
    
    Update() {
        this.y += speed;
        
        if (this.y > canvas.height + 100) {
            this.dead = true;
        }
    }
    //Движение игрока
    Move(d) {
        this.x += d;
        this.x = Math.max(0, Math.min(canvas.width - this.width, this.x)); //ограничения 
    }
    //Проерка столкновения
    Collide(obj) {
        if (!obj) return false;
        //Отступ для столкновения
        const buffer = 5;
        // Границы игрока с отступом
        const playerLeft = this.x + buffer;
        const playerRight = this.x + this.width - buffer;
        const playerTop = this.y + buffer;
        const playerBottom = this.y + this.height - buffer;
        
        const objLeft = obj.x + buffer;
        const objRight = obj.x + obj.width - buffer;
        const objTop = obj.y + buffer;
        const objBottom = obj.y + obj.height - buffer;
        //Проверка пересечения
        return (playerLeft < objRight &&
                playerRight > objLeft &&
                playerTop < objBottom &&
                playerBottom > objTop);
    }
}

class PoliceCar extends GameObject {
    constructor(x, y) {
        super('images/police.png', x, y, 'police');
        this.sirenActive = false; //Мигание сирены
        this.sirenTimer = 0; //Таймер для мигания
        this.chaseSpeed = 4.5; //Скорость полиции
    }
    
    Update() {
        this.y += this.chaseSpeed;
        //Переключение состояния сирены
        this.sirenTimer++;
        if (this.sirenTimer % 30 === 0) {
            this.sirenActive = !this.sirenActive;
        }
    }
    // Преследования игрока
    Chase(playerX) {
        const diff = playerX - this.x;
        if (Math.abs(diff) > 5) {
            this.x += diff * 0.05; //Движение к игроку
        }
        this.x = Math.max(0, Math.min(canvas.width - this.width, this.x));
    }
}
// Функции меню
window.showGame = function() {
    document.getElementById('mainMenu').style.display = 'none';
    document.getElementById('gameContainer').style.display = 'block';
    Init();
    Start();
};

window.showRules = function() {
    document.getElementById('mainMenu').style.display = 'none';
    document.getElementById('rulesMenu').style.display = 'block';
};

window.showRecords = function() {
    document.getElementById('mainMenu').style.display = 'none';
    document.getElementById('recordsMenu').style.display = 'block';
    updateRecordsDisplay(); 
};

window.showMainMenu = function() {
    document.getElementById('mainMenu').style.display = 'block';
    document.getElementById('rulesMenu').style.display = 'none';
    document.getElementById('recordsMenu').style.display = 'none';
    document.getElementById('gameOverMenu').style.display = 'none';
    document.getElementById('fineMenu').style.display = 'none';
    document.getElementById('gameContainer').style.display = 'none';
    Stop();
};

window.restartGame = function() {
    document.getElementById('gameOverMenu').style.display = 'none';
    document.getElementById('fineMenu').style.display = 'none';
    document.getElementById('gameContainer').style.display = 'block';
    
    // Сброс всех переменных
    speedValue = 60;
    speed = baseSpeed;
    policeState = 'none';
    policeCar = null;
    policeWarningTimer = 0;
    policeSpawnTimer = 0;
    speedBoostActive = false;
    
    Init();
    Start();
}
// Игроые функции
function RandomInteger(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}
//Начало игры (создание дорог, игрока...)
function Init() {
    roads = [
        new Road('images/road.png', 0),
        new Road('images/road.png', -600)
    ];
    
    objects = [
        new GameObject('images/car.png', canvas.width / 2 - 20, canvas.height - 100, 'player')
    ];
    
    player = 0;
    fuel = 100;
    gameTime = 0;
    speedValue = 60;
    speed = baseSpeed;
    policeState = 'none';
    policeCar = null;
    policeWarningTimer = 0;
    policeSpawnTimer = 0;
    speedBoostActive = false;
    updateUI();
}
//Обновление интерфейса
function updateUI() {
    if (fuelElement) fuelElement.textContent = Math.round(fuel); //текст топлива
    fuelFill.style.width = `${(fuel / maxFuel) * 100}%`;//длина полоски топлива
    
    minutes = Math.floor(gameTime / 60);//минуты и секунды
    seconds = gameTime % 60;//обновление времени
    if (timeElement) {
        timeElement.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    //изменения цвета полоски топлива(если мало)
    if (fuel < 30) {
        fuelFill.style.background = 'linear-gradient(90deg, #ff0000, #ff4444)';
    } else {
        fuelFill.style.background = 'linear-gradient(90deg, #ff6b6b, #ff8e8e)';
    }
}
//запуск
function Start() {
    if (!gameRunning) {
        gameRunning = true;
        timer = requestAnimationFrame(Update);
    }
}
//Останока
function Stop() {
    gameRunning = false;
    if (timer) {
        cancelAnimationFrame(timer);
        timer = null;
    }
}

function showWarning(message, color, duration = 2000) {
    const warningContainer = document.getElementById('warningContainer');
    if (message.includes('НАЖМИТЕ') || message.includes('ОБГОНИ')) { //позиция  зависимости от типа сообщения
        warningContainer.style.top = '250px'; 
        warningContainer.style.fontSize = '20px'; 
        warningContainer.style.zIndex = '1000';
    } else {
        warningContainer.style.top = '150px'; //для обычных сообщения
        warningContainer.style.fontSize = '16px';
    }
    
    const warning = document.createElement('div');
    warning.className = 'police-warning';
    warning.textContent = message;
    warning.style.background = color === 'red' ? 'rgba(255, 0, 0, 0.95)' : // цвет фона от типа сообщения
                               color === 'orange' ? 'rgba(255, 165, 0, 0.95)' : 
                               'rgba(0, 255, 0, 0.95)';
    warning.style.fontSize = message.includes('НАЖМИТЕ') ? '20px' : '16px'; 
    warning.style.padding = message.includes('НАЖМИТЕ') ? '15px 30px' : '10px 20px';
    warning.style.border = '2px solid white';
    warning.style.borderRadius = '10px'; 
    warning.style.boxShadow = '0 0 15px rgba(0,0,0,0.7)';
    
    warningContainer.innerHTML = '';
    warningContainer.appendChild(warning);
    
    setTimeout(() => { //зависимость от времени
        if (warningContainer.firstChild === warning) {
            warning.remove();
            // не сбрасываем позицию
        }
    }, duration);
}

function showFine() {
    Stop();
    
    document.getElementById('gameContainer').style.display = 'block';
    document.getElementById('gameOverMenu').style.display = 'none';
    
    const fineMenu = document.getElementById('fineMenu');
    if (fineMenu) {
        fineMenu.style.display = 'block';
    }
    
    document.getElementById('fineAmount').textContent = fineAmount + '$';
    document.getElementById('fineReason').textContent = 'Пойман полицией';
}

function updateRecordsDisplay() {
  
    let records = JSON.parse(localStorage.getItem('raceRecords')) || [];
    
    let recordsHTML = '';
    
    if (records.length === 0) {
        recordsHTML = '<div class="record-item">Пока нет рекордов</div>';
    } else {
        records.forEach((record, index) => {
            let medal = '';
            let medalClass = '';
            
            if (index === 0) {
                medal = '🥇';
                medalClass = 'gold';
            } else if (index === 1) {
                medal = '🥈';
                medalClass = 'silver';
            } else if (index === 2) {
                medal = '🥉';
                medalClass = 'bronze';
            }
            
            recordsHTML += `<div class="record-item ${medalClass}">
                <span>${medal} ${index + 1}. ${record.timeString}</span>
            </div>`;
        });
    }
    const recordsContainer = document.querySelector('#recordsMenu .records-list');
    if (recordsContainer) {
        recordsContainer.innerHTML = recordsHTML;
    } else {
        console.log('Контейнер для рекордов не найден');
    }
}

function GameOver() {
    Stop();
    
    const fineMenu = document.getElementById('fineMenu');
    if (fineMenu) {
        fineMenu.style.display = 'none';
    }
    
    const minutes = Math.floor(gameTime / 60);
    const seconds = gameTime % 60;
    const timeString = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    
    // Получаем текущие рекорды
    let records = JSON.parse(localStorage.getItem('raceRecords')) || [];
    
    // Проверяем, является ли время рекордным (чем больше, тем лучше)
    let isNewRecord = false;
    if (records.length < 10 || gameTime > records[records.length - 1].time) { // Меняем < на >
        isNewRecord = true;
    }
    
    // Сохраняем рекорд
    records.push({
        time: gameTime,
        timeString: timeString
    });
    
    // Сортируем по времени (чем больше, тем лучше) - по убыванию
    records.sort((a, b) => b.time - a.time); // Меняем a.time - b.time на b.time - a.time
    
    // Оставляем только топ-10
    records = records.slice(0, 10);
    
    // Сохраняем в localStorage
    localStorage.setItem('raceRecords', JSON.stringify(records));
    
    // Обновляем таблицу
    updateRecordsDisplay();
    
    // Отображаем результат
    document.getElementById('finalTime').textContent = timeString;
    
    if (isNewRecord) {
        document.getElementById('newRecord').innerHTML = '🏆 НОВЫЙ РЕКОРД! 🏆';
    } else {
        document.getElementById('newRecord').innerHTML = '⚡';
    }
    
    document.getElementById('gameContainer').style.display = 'none';
    document.getElementById('gameOverMenu').style.display = 'block';
}

function SpawnObjects() {
    // Машины (3% вероятность)
    if (RandomInteger(0, 100) > 97) {
        const side = RandomInteger(0, 100) > 50 ? 'left' : 'right';
        const rotation = side === 'left' ? 180 : 0;
        
        const rand = RandomInteger(0, 100);
        let image, type;
        
        if (rand > 80) {
            image = 'images/truck.png';
            type = 'truck';
        } else {
            image = 'images/car_red.png';
            type = 'enemy';
        }
        
        objects.push(new GameObject(
            image,
            side === 'left' ? RandomInteger(30, 150) : RandomInteger(250, canvas.width - 70),
            RandomInteger(-600, -100),
            type,
            rotation
        ));
    }
    
    // Топливо (0.5% вероятность)
    if (RandomInteger(0, 1000) > 995) {
        objects.push(new GameObject(
            'images/fuel.png',
            RandomInteger(30, canvas.width - 70),
            RandomInteger(-600, -100),
            'fuel',
            0
        ));
    }
}
// Механика полиции
function startPoliceWarning() {
    policeState = 'warning';
    policeWarningTimer = 0;
    showWarning('⚠ ПРЕВЫШЕНИЕ СКОРОСТИ! СНИЗЬТЕ СКОРОСТЬ! ⚠', 'orange', 5000);
}

function spawnPolice() {
    policeState = 'chasing';
    policeCar = new PoliceCar(objects[player].x, -150);
    objects.push(policeCar);
    showWarning(' ПОЛИЦИЯ НАЧАЛА ПРЕСЛЕДОВАНИЕ! ', 'red', 3000);
}

function startEvadeMode() {
    policeState = 'evade';
    policeEvadeTimer = 0;
    policeEvadeCurrentKey = 0;
    policeEvadeSuccess = false;
    
    const keys = ['R', 'X', 'F'];
    for (let i = keys.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [keys[i], keys[j]] = [keys[j], keys[i]];
    }
    policeEvadeKeys = [...keys];
    const warningContainer = document.getElementById('warningContainer');
    warningContainer.innerHTML = '';
    warningContainer.style.top = '250px'; 
    warningContainer.style.zIndex = '1000';
    
    const keysDisplay = policeEvadeKeys.join(' → ');
    showWarning(` НАЖМИТЕ: ${keysDisplay} (10 секунд) `, 'red', 10000);
}

function evadeSuccess() {
    policeState = 'none';
    policeEvadeSuccess = true;
    
    if (policeCar) {
        policeCar.dead = true;
        policeCar = null;
    }
    
    objects = objects.filter(obj => obj.type !== 'police');
    const warningContainer = document.getElementById('warningContainer');
    showWarning(' ВЫ ОБОГНАЛИ ПОЛИЦИЮ! +20 ТОПЛИВА ', 'green', 3000);
    
    fuel = Math.min(fuel + 20, maxFuel);
    updateUI();
}
function evadeFailed() {
    policeState = 'none';
    
    // Полиция ловит игрока
    if (policeCar) {
        policeCar.dead = true;
        policeCar = null;
    }
    
    // Удаляем полицейскую машину из объектов
    objects = objects.filter(obj => obj.type !== 'police');
    
    // Штраф
    fineAmount = 1000;
    
    const warningContainer = document.getElementById('warningContainer');
    warningContainer.style.top = '100px';
    
    showFine();
}
// Обработка кнопок
window.addEventListener('keydown', (e) => {
    if (!gameRunning) return;
    
    // Если в режиме обгона, то обрабатываются буквы
    if (policeState === 'evade') {
        // R=82, X=88, F=70
        if (e.keyCode === 82 || e.keyCode === 88 || e.keyCode === 70) {
            const currentKey = policeEvadeKeys[policeEvadeCurrentKey];
            let keyMatched = false;
            
            if (currentKey === 'R' && e.keyCode === 82) keyMatched = true;
            else if (currentKey === 'X' && e.keyCode === 88) keyMatched = true;
            else if (currentKey === 'F' && e.keyCode === 70) keyMatched = true;
            
            if (keyMatched) {
                policeEvadeCurrentKey++;
                
                if (policeEvadeCurrentKey < policeEvadeKeys.length) {
                    const remaining = policeEvadeKeys.slice(policeEvadeCurrentKey).join(' → ');
                    showWarning(`✅ СЛЕДУЮЩАЯ: ${remaining}`, 'green', 1000);
                } else {
                    // Если все нажаты
                    evadeSuccess();
                }
            } else {
                // Неправильная кнопка
                showWarning(' НЕПРАВИЛЬНАЯ КНОПКА', 'red', 500);
            }
            e.preventDefault();
            return;
        }
    }
    
    // Обычное управление
    switch(e.keyCode) {
        case 37: // Влево
            objects[player].Move(-8);
            break;
        case 39: // Вправо
            objects[player].Move(8);
            break;
        case 16: // Shift
        case 17: // Ctrl
            speedBoostActive = true;
            break;
    }
});

window.addEventListener('keyup', (e) => {
    if (e.keyCode === 16 || e.keyCode === 17) {
        speedBoostActive = false;
    }
});
// Основной игровой цикл
function Update() {
    if (!gameRunning) return;
    
    // Скорость игрока
    const previousSpeed = speedValue;
    
    if (speedBoostActive) {
        speedValue = Math.min(speedValue + 0.4, maxSpeedValue);
        speed = baseSpeed + (speedValue - baseSpeedValue) / 18;
    } else {
        speedValue = Math.max(speedValue - 0.25, baseSpeedValue);
        speed = Math.max(baseSpeed, baseSpeed + (speedValue - baseSpeedValue) / 18);
    }
    
    document.getElementById('speedValue').textContent = Math.round(speedValue);
    
    // Обработка полиции
    
    // Проверка превышения скорости
    if (speedValue > 100) {
        if (policeState === 'none') {
            // Предупреждение
            policeState = 'warning';
            policeWarningTimer = 0;
            showWarning(' ПРЕВЫШЕНИЕ СКОРОСТИ! У ВАС 5 СЕКУНД ', 'orange', 5000);
        }
    } else {
        // Если скорость снизилась до нормы - сбрасывается
        if (policeState === 'warning') {
            policeState = 'none';
            showWarning(' СКОРОСТЬ В НОРМЕ', 'green', 2000);
        }
    }
    
    // Обработка предупреждения
    if (policeState === 'warning') {
        policeWarningTimer++;
        
        // Если скорость не снизилась за 5 секунд (300 кадров)
        if (policeWarningTimer > 300 && speedValue > 100) {
            spawnPolice();
        }
    }
    
    // Погоня
    if (policeState === 'chasing' && policeCar) {
        policeCar.Chase(objects[player].x);
        
        const distanceY = Math.abs(policeCar.y - objects[player].y);
        const distanceX = Math.abs(policeCar.x - objects[player].x);
        
        // Если полиция догнала, то начинается режим обгона
        if (distanceY < 60 && distanceX < 50) {
            startEvadeMode();
        }
        
        // Если полиция близко, предупреждение 
        if (distanceY < 150 && distanceX < 100) {
            showWarning(' ПОЛИЦИЯ БЛИЗКО ', 'red', 1000);
        }
    }
    
    // Режим обгона
    if (policeState === 'evade') {
        policeEvadeTimer++;
        
        // Показываеся подсказка каждую секунду 
        if (policeEvadeTimer % 60 === 0 && policeEvadeTimer < 420) { 
            const remaining = policeEvadeKeys.slice(policeEvadeCurrentKey).join(' → ');
            const timeLeft = 7 - Math.floor(policeEvadeTimer / 60);
            
            // Показывается напоминание
            if (policeEvadeTimer % 120 === 0) { 
                showWarning(` Осталось ${timeLeft}с: ${remaining}`, 'orange', 1000);
            }
        }
        
        // Если успешно нажаты все кнопки
        if (policeEvadeCurrentKey >= policeEvadeKeys.length) {
            evadeSuccess();
            return;
        }
        
        // Если не успели за 7 секунд (420 кадров)
        if (policeEvadeTimer > 420) {
            evadeFailed();
            return;
        }
    }
    
    // Обновление времени и топлива
    frameCount++;
    if (frameCount % 60 === 0) {
        gameTime++;
        fuel -= speedValue > 100 ? 4 : 1;
        updateUI();
        
        if (fuel <= 0) {
            GameOver();
            return;
        }
    }
    
    // Обновление дорог
    roads[0].Update(roads[1]);
    roads[1].Update(roads[0]);
    
    // Генерация объектов
    SpawnObjects();
    
    // Обновление объектов (кроме игрока)
    for (let i = objects.length - 1; i >= 0; i--) {
        if (i !== player) {
            objects[i].Update();
        }
    }
    
    // Проверка столкновений
    for (let i = objects.length - 1; i >= 0; i--) {
        if (i !== player && objects[i] && objects[player]) {
            
            if (objects[player].Collide(objects[i])) {
                if (objects[i].type === 'fuel') {
                    fuel = Math.min(fuel + 30, maxFuel);
                    objects.splice(i, 1);
                    updateUI();
                    showWarning(' ТОПЛИВО +30', 'green');
                } 
                else if (objects[i].type === 'enemy' || objects[i].type === 'truck') {
                    GameOver();
                    return;
                }
                
            }
        }
    }
    
    // Удаление мертвых объектов
    objects = objects.filter(obj => !obj.dead);
    
    Draw();
    timer = requestAnimationFrame(Update);
}
// Отрисовка
function Draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Дороги
    for (let i = 0; i < roads.length; i++) {
        if (roads[i].imageLoaded) {
            ctx.drawImage(
                roads[i].image,
                0, 0,
                roads[i].image.width,
                roads[i].image.height,
                roads[i].x,
                roads[i].y,
                canvas.width,
                canvas.height
            );
        } else {
            ctx.fillStyle = '#444';
            ctx.fillRect(roads[i].x, roads[i].y, canvas.width, canvas.height);
        }
    }
    
    // Разметка
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 3;
    ctx.setLineDash([20, 30]);
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 0);
    ctx.lineTo(canvas.width / 2, canvas.height);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // Объекты
    for (let i = 0; i < objects.length; i++) {
        ctx.save();
        
        if (objects[i].rotation === 180) {
            ctx.translate(objects[i].x + objects[i].width/2, objects[i].y + objects[i].height/2);
            ctx.rotate(Math.PI);
            ctx.translate(-objects[i].width/2, -objects[i].height/2);
        }
        
        if (objects[i].imageLoaded) {
            ctx.drawImage(
                objects[i].image,
                objects[i].rotation === 180 ? objects[i].x : objects[i].x,
                objects[i].rotation === 180 ? objects[i].y : objects[i].y,
                objects[i].width, objects[i].height
            );
        } else {
            ctx.fillStyle = objects[i].type === 'fuel' ? '#ffff00' : 
                           objects[i].type === 'police' ? '#0000ff' : '#ff0000';
            ctx.fillRect(
                objects[i].rotation === 180 ? objects[i].x : objects[i].x,
                objects[i].rotation === 180 ? objects[i].y : objects[i].y,
                objects[i].width, objects[i].height
            );
        }
        
        ctx.restore();
        
        // Мигалка для полиции
        if (objects[i] && objects[i].type === 'police' && objects[i].sirenActive) {
            ctx.fillStyle = '#ff0000';
            ctx.beginPath();
            ctx.arc(objects[i].x + 20, objects[i].y - 5, 5, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#0000ff';
            ctx.beginPath();
            ctx.arc(objects[i].x + 20, objects[i].y - 15, 5, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    
    // Интерфейс режима обгона (в верхней части экрана)
    if (policeState === 'evade') {

    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillRect(0, 400, canvas.width, 180); 
    
    // Рамка
    ctx.strokeStyle = '#ff0000';
    ctx.lineWidth = 3; // БЫЛО: 4
    ctx.strokeRect(5, 405, canvas.width - 10, 170); 
    
    // Заголовок
    ctx.fillStyle = '#ff0000';
    ctx.font = 'bold 20px Arial'; 
    ctx.textAlign = 'center';
    ctx.fillText(' ОБГОНИ ПОЛИЦИЮ!', canvas.width/2, 440); 
    
    // Отображение кнопок
    ctx.font = 'bold 36px Arial'; 
    let xPos = canvas.width/2 - 70; 
    
    for (let i = 0; i < policeEvadeKeys.length; i++) {
        if (i < policeEvadeCurrentKey) {
            ctx.fillStyle = '#00ff00';
            ctx.fillText('✓', xPos + i * 50, 500); 
        } else {
            ctx.fillStyle = '#ffffff';
            ctx.fillText(policeEvadeKeys[i], xPos + i * 50, 500); 
        }
    }
    
    // Таймер
    const timeLeft = Math.max(0, 7 - Math.floor(policeEvadeTimer / 60));
    ctx.fillStyle = timeLeft < 3 ? '#ff0000' : '#ffd700';
    ctx.font = 'bold 24px Arial'; 
    ctx.fillText(` ${timeLeft}с`, canvas.width/2, 540); 
}
}
// Запуск
window.addEventListener('load', () => {
    console.log('Страница загружена');
    
    // Обновление таблицы рекордов
    updateRecordsDisplay();
    
    const images = [
        'images/road.png',
        'images/car.png',
        'images/car_red.png',
        'images/fuel.png',
        'images/police.png',
        'images/truck.png'
    ];
    
    images.forEach(src => {
        const img = new Image();
        img.src = src + '?v=' + Date.now();
        img.onload = () => console.log('Загружено:', src);
        img.onerror = () => console.log('ОШИБКА загрузки:', src);
    });
});