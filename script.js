const observer = new IntersectionObserver((entries) => entries.forEach(entry => {
    if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
    }
}))

document.querySelectorAll('.reveal').forEach(el => {
    observer.observe(el);
});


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