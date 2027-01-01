// Следит за появлением элементов с классом .reveal в видимой области страницы.
const observer = new IntersectionObserver((entries) => entries.forEach(entry => {
    if (entry.isIntersecting) {
        // Запускает CSS-анимацию появления и перестаёт следить за уже показанным элементом.
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
    }
}))

// Регистрирует каждый элемент, который должен появляться при прокрутке.
document.querySelectorAll('.reveal').forEach(el => {
    observer.observe(el);
});


// Неактивный пример старой анимации вступительной заставки.
// const curtains = document.querySelector('.intro-curtains');
// const introTitle = document.querySelector('.intro-title p');
// window.addEventListener('load', () => {
//     setTimeout(() => {
//         curtains.addEventListener('transitionend', () => {
//             introTitle.classList.add('moved');
//         }, { once: true });

//         curtains.classList.add('open');
//     }, 1500);
// });


// Общая область, в которой находятся hotspot-точки, подписи и SVG-линия.
const layer = document.querySelector('.hotspots-layer');
// SVG-элемент и единственный путь, геометрию которого строим динамически.
const svg = layer.querySelector('.leader-lines');
const path = svg.querySelector('.leader');
// Идентификатор сейчас активной точки/подписи; нужен, чтобы не перезапускать ту же пару.
let activeTarget = null;
// Счётчик запусков: помогает отбрасывать устаревшие callbacks после быстрого переключения.
let drawVersion = 0;
// Ссылка на обработчик окончания текущей анимации, чтобы снять его при переключении цели.
let pendingTransition = null;

// Строит линию для пары .hotspot и .callout с одинаковым data-target.
function drawLine(target) {
    // Если эта пара уже активна, ничего не пересчитываем и не перезапускаем.
    if (activeTarget === target) return;

    // Находит точку и подпись, связанные общим значением data-target.
    const dot = layer.querySelector(
        `.hotspot[data-target="${target}"]`
    );

    const label = layer.querySelector(
        `.callout[data-target="${target}"]`
    );

    // Без обоих элементов невозможно построить корректную линию.
    if (!dot || !label) return;

    // Убирает обработчик завершения предыдущей анимации, если пользователь быстро
    // переключился на другую точку.
    if (pendingTransition) {
        path.removeEventListener('transitionend', pendingTransition);
        pendingTransition = null;
    }

    // Запоминает новую активную пару и номер этого запуска.
    activeTarget = target;
    const version = ++drawVersion;

    // Скрывает предыдущую подпись; новая станет видимой после прорисовки линии.
    layer.querySelectorAll('.callout.is-visible').forEach(item => {
        item.classList.remove('is-visible');
    });

    // Получает прямоугольники элементов в координатах окна браузера.
    const bounds = layer.getBoundingClientRect();
    const dotRect = dot.getBoundingClientRect();
    const labelRect = label.getBoundingClientRect();

    // Находит центр hotspot и переводит координаты из окна в систему координат слоя.
    const x1 = dotRect.left + dotRect.width / 2 - bounds.left;
    const y1 = dotRect.top + dotRect.height / 2 - bounds.top;

    // Так же находит центр подписи относительно слоя.
    const x2 = labelRect.left + labelRect.width / 2 - bounds.left;
    const y2 = labelRect.top + labelRect.height / 2 - bounds.top;

    // Разница между центрами показывает направление от точки к подписи.
    const dx = x2 - x1;
    const dy = y2 - y1;

    // Начальные значения — центры элементов; ниже они уточняются до ближайших краёв.
    let startX = x1;
    let startY = y1;
    let endX = x2;
    let endY = y2;

    // Если горизонтальное расстояние не меньше вертикального, соединяем боковые края.
    if (Math.abs(dx) >= Math.abs(dy)) {
        // Линия выходит с той стороны точки, которая обращена к подписи.
        startX = dx >= 0
            ? dotRect.right - bounds.left
            : dotRect.left - bounds.left;
        // Линия заканчивается в центре ближайшей боковой границы подписи.
        endX = dx > 0
            ? labelRect.left - bounds.left
            : labelRect.right - bounds.left;
        // Подпись и точка выровнены по вертикали, поэтому конец находится на её центре.
        endY = y2;
    } else {
        // Для преимущественно вертикального расположения выбираются верхний/нижний края.
        startY = dy >= 0
            ? dotRect.bottom - bounds.top
            : dotRect.top - bounds.top;
        // По горизонтали линия идёт к центру подписи.
        endX = x2;
        // Завершает линию в центре ближайшей горизонтальной границы подписи.
        endY = dy > 0
            ? labelRect.top - bounds.top
            : labelRect.bottom - bounds.top;
    }

    // Подгоняет координатную систему SVG под фактический размер слоя в пикселях.
    svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);

    // Мгновенно прячет старый путь, чтобы новая линия не появилась поверх старой.
    path.style.transition = 'none';
    path.style.strokeDashoffset = '1';
    // Принудительно применяет сброс до изменения геометрии пути.
    void getComputedStyle(path).strokeDashoffset;

    // Задаёт SVG-путь от рассчитанной точки начала до точки окончания.
    path.setAttribute(
        'd',
        `M ${startX} ${startY} L ${endX} ${endY}`
    );

    // Возвращает CSS-переход и фиксирует начальное скрытое состояние перед анимацией.
    path.style.removeProperty('transition');
    void getComputedStyle(path).strokeDashoffset;

    // При настройке уменьшения движения сразу показывает линию и подпись без анимации.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        path.style.strokeDashoffset = '0';
        label.classList.add('is-visible');
        return;
    }

    // Показывает подпись только после завершения анимации прорисовки линии.
    const revealLabel = event => {
        // Игнорирует другие transitionend-события, например от дочерних SVG-элементов.
        if (event.target !== path || event.propertyName !== 'stroke-dashoffset') return;

        // Если после запуска уже выбрана другая пара, этот callback устарел.
        if (version !== drawVersion) {
            path.removeEventListener('transitionend', revealLabel);
            if (pendingTransition === revealLabel) pendingTransition = null;
            return;
        }

        // Линия дорисована: раскрывает ссылку и очищает обработчик.
        label.classList.add('is-visible');
        path.removeEventListener('transitionend', revealLabel);
        pendingTransition = null;
    };

    // Сохраняет callback и ждёт окончания CSS-перехода пути.
    pendingTransition = revealLabel;
    path.addEventListener('transitionend', revealLabel);
    // Фиксирует стартовое значение offset до следующего кадра, когда начнётся анимация.
    void getComputedStyle(path).strokeDashoffset;

    // В следующем кадре снимает смещение штриха: CSS-анимация проявляет линию.
    requestAnimationFrame(() => {
        // Не запускает прорисовку, если за это время пользователь выбрал другую пару.
        if (version !== drawVersion) return;
        path.style.strokeDashoffset = '0';
    });
}

// Обработчик наведения мыши и клавиатурного фокуса на точку или ссылку.
function handleEnter(event) {
    // Ищет ближайший hotspot или callout для исходного элемента события.
    const hotspot = event.target.closest('.hotspot');
    const callout = event.target.closest('.callout');

    // Берёт общий идентификатор пары из точки или подписи.
    const target = hotspot?.dataset.target || callout?.dataset.target;

    // Если событие произошло не на hotspot/callout, ничего не делает.
    if (!target) return;

    // Строит линию и показывает соответствующую подпись после её прорисовки.
    drawLine(target);
}

// Наведение активирует мышью; focusin обеспечивает такое же поведение с клавиатуры.
layer.addEventListener('mouseover', handleEnter);
layer.addEventListener('focusin', handleEnter);

(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const cards = document.querySelectorAll(
        '#characters .character-card:not([data-id="unknown"])'
    );
    const randomBetween = (min, max) => Math.random() * (max - min) + min;

    cards.forEach(card => {
        const portrait = card.querySelector('.portrait');
        if (!portrait || portrait.querySelector('.character-firefly')) return;

        const particles = document.createDocumentFragment();

        for (let i = 0; i < 10; i += 1) {
            const particle = document.createElement('span');
            const duration = randomBetween(11, 23);
            const brightness = randomBetween(0.35, 0.8);
            const leftSide = Math.random() < 0.5;

            particle.className = 'character-firefly';
            particle.style.setProperty(
                '--firefly-x',
                `${randomBetween(leftSide ? 3 : 84, leftSide ? 17 : 97)}%`
            );
            particle.style.setProperty('--firefly-y', `${randomBetween(14, 88)}%`);
            particle.style.setProperty('--firefly-size', `${randomBetween(2, 4.5)}px`);
            particle.style.setProperty('--firefly-brightness', brightness.toFixed(2));
            particle.style.setProperty('--firefly-dim', (brightness * 0.55).toFixed(2));
            particle.style.setProperty('--firefly-duration', `${duration.toFixed(2)}s`);
            particle.style.setProperty(
                '--firefly-delay',
                `-${randomBetween(0, duration).toFixed(2)}s`
            );

            for (let step = 1; step <= 3; step += 1) {
                particle.style.setProperty(
                    `--drift-${step}-x`,
                    `${randomBetween(-18, 18).toFixed(1)}px`
                );
                particle.style.setProperty(
                    `--drift-${step}-y`,
                    `${randomBetween(-22, 22).toFixed(1)}px`
                );
            }

            particles.append(particle);
        }

        portrait.prepend(particles);
    });
})();



const charCards = document.querySelector('.character-cards');
charCards.addEventListener('pointerdown', openCharPanel);
charCards.addEventListener('change', updateTagSelection);

function openCharPanel(e) {
    const card = e.target.closest('.character-card');
    if (!card) return;
    if (card.classList.contains('is-active')) return;

    charCards.querySelectorAll('.character-card.is-active').forEach(el => {
        el.classList.remove('is-active');
        const panel = el.querySelector('.character-panel');
        if (panel) panel.hidden = true;
    });
    card.classList.add('is-active');
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });

    const panel = card.querySelector('.character-panel');
    if (panel) panel.hidden = false;
}

document.addEventListener('pointerdown', closeCharPanel);
function closeCharPanel(e) {
    const activeCard = charCards.querySelector('.character-card.is-active');
    if (!activeCard || activeCard.contains(e.target)) return;
    activeCard.classList.remove('is-active');
    const panel = activeCard.querySelector('.character-panel');
    if (panel) panel.hidden = true;
}

function updateTagSelection(e) {
    const tagList = e.target.closest('.tag-list');
    if (!tagList) return;

    const selectedCount = tagList.querySelectorAll('input:checked').length;
    tagList.querySelectorAll('input:not(:checked)').forEach(checkbox => {
        checkbox.disabled = selectedCount >= 5;
    });
}
const gallery = document.querySelector('.gallery-grid');
const lightbox = document.querySelector('.lightbox');
const lightboxImage = document.querySelector('.lightbox-image');

gallery.addEventListener('click', showLightbox);

function showLightbox(e) {
    const openLB = e.target.closest('.gallery-item');
    if (!openLB) return;
    currentIndex = Array.from(gallery.querySelectorAll('.gallery-item')).indexOf(openLB);
    const source = openLB.querySelector('img').src;
    lightbox.querySelector('.lightbox-image').src = source;
    lightbox.showModal();
}

let currentIndex = 0;



function showImage(index) {
    currentIndex = index;

    lightboxImage.src = images[currentIndex];
}

const nextBtn = document.querySelector('.lightbox-next');
const prevBtn = document.querySelector('.lightbox-prev');
const closeBtn = document.querySelector('.lightbox-close');

function closeLightbox(event) {
    if (event.target === closeBtn || event.target === lightbox) {
        lightbox.close();
    }
}

const images = [
    './assets/images/gallery/poster_01.webp',
    './assets/images/gallery/poster_02.webp',
    './assets/images/gallery/poster_03.webp',
    './assets/images/gallery/scene_01.webp',
    './assets/images/gallery/scene_02.webp',
    './assets/images/gallery/scene_03.webp',
    './assets/images/gallery/scene_04.webp',
    './assets/images/gallery/scene_05.webp',
    './assets/images/gallery/scene_06.webp',
    './assets/images/gallery/scene_07.webp',
    './assets/images/gallery/scene_08.webp'
];


nextBtn.addEventListener('click', () => showImage((currentIndex + 1) % images.length));
prevBtn.addEventListener('click', () => showImage((currentIndex - 1 + images.length) % images.length));
lightbox.addEventListener('click', closeLightbox);
document.addEventListener('keydown', (event) => {
    if (!lightbox.open) return;

    if (event.key === 'ArrowRight') {
        event.preventDefault();
        showImage((currentIndex + 1) % images.length);
    } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        showImage((currentIndex - 1 + images.length) % images.length);
    }
});


    const icons = {
        play: new Image(),
        playHover: new Image(),
        pause: new Image(),
        pauseHover: new Image()
    };

    icons.play.src = './assets/images/play icon.webp';
    icons.playHover.src = './assets/images/play icon shine.webp';
    icons.pause.src = './assets/images/stop icon.webp';
    icons.pauseHover.src = './assets/images/stop icon shine.webp';

document.querySelectorAll('.audio-player').forEach(player => {
    const audio = player.querySelector('.audio');
    const progress = player.querySelector('.progress');
    const playButton = player.querySelector('.play-button');
    const playImage = playButton.querySelector('img');
    const duration = player.querySelector('.duration');
    const current = player.querySelector('.current-time');

    audio.addEventListener('loadedmetadata', () => {
    const minutes = Math.floor(audio.duration / 60);
    const seconds = Math.floor(audio.duration % 60);

    duration.textContent = `${minutes}:${String(seconds).padStart(2, '0')}`;
    });



    audio.addEventListener('timeupdate', () => {
        progress.value = (audio.currentTime / audio.duration) * 100;

        const currentMinutes = Math.floor(audio.currentTime / 60);
        const currentSeconds = Math.floor(audio.currentTime % 60);
        current.textContent = `${currentMinutes}:${String(currentSeconds).padStart(2, '0')}`;
    });

    progress.addEventListener('input', () => {
        audio.currentTime = (progress.value / 100) * audio.duration;
    });

    audio.addEventListener('play', () => {
        document.querySelectorAll('audio.audio').forEach(otherAudio => {
            if (otherAudio !== audio) otherAudio.pause();
        });
        playImage.src = icons.pause.src;
        playButton.dataset.state = 'stop';
    });

    audio.addEventListener('pause', () => {
        playImage.src = icons.play.src;
        playButton.dataset.state = 'play';
    });

    playButton.addEventListener('click', () => {
        if (audio.paused) {
            audio.play();
        } else {
            audio.pause();
        }
    });

    playButton.addEventListener('mouseenter', () => {
        playImage.src = playButton.dataset.state === 'play'
            ? icons.playHover.src
            : icons.pauseHover.src;
    });

    playButton.addEventListener('mouseleave', () => {
        playImage.src = playButton.dataset.state === 'play'
            ? icons.play.src
            : icons.pause.src;
    });
});



const feedbackForm = document.querySelector('.feedback-form');
const feedbackStatus = feedbackForm.querySelector('.feedback-status');
const submitButton = feedbackForm.querySelector('.feedback-submit');

feedbackForm.addEventListener('submit', async event => {
    event.preventDefault();

    if (!feedbackForm.checkValidity()) {
        feedbackForm.reportValidity();
        return;
    }

    const formData = new FormData(feedbackForm);

    submitButton.disabled = true;
    feedbackStatus.textContent = 'Отправляем сообщение...';

    try {
        const response = await fetch('/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: new URLSearchParams(formData).toString()
        });

        if (!response.ok) {
            throw new Error('Ошибка отправки');
        }

        feedbackStatus.textContent = 'Сообщение успешно отправлено!';
        feedbackForm.reset();

    } catch (error) {
        feedbackStatus.textContent = 'Не удалось отправить сообщение. Попробуй ещё раз.';

    } finally {
        submitButton.disabled = false;
    }
});


document.addEventListener('DOMContentLoaded', () => {
    const ageConsent = document.querySelector('#age-consent');
    if (!localStorage.getItem('ageConsent')) {
        ageConsent.showModal();
    }

    ageConsent.addEventListener('submit', (e) => {
    if (e.submitter.value === 'cancel') {
        e.preventDefault();

        ageConsent.innerHTML = `
            <p>Извини, но доступ к сайту разрешён только взрослым.</p>
        `;
    }

    ageConsent.addEventListener('close', () => {
    if (ageConsent.returnValue === 'confirm') {
        localStorage.setItem('ageConsent', 'true');
    }
    });
});


})