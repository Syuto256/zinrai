let currentScene = 'title';
let requestAnimationId;
let game;

const Scenes = {
    title: document.getElementById('scene-title'),
    gameover: document.getElementById('scene-gameover'),
    clear: document.getElementById('scene-clear')
};

function switchScene(newScene) {
    // Hide all scenes
    Object.values(Scenes).forEach(el => {
        if(el) el.classList.remove('active');
        if(el) el.classList.add('hidden');
    });
    
    if (Scenes[newScene]) {
        Scenes[newScene].classList.remove('hidden');
        // brief delay for transition effect
        setTimeout(() => {
            Scenes[newScene].classList.add('active');
        }, 50);
    }

    currentScene = newScene;

    if (newScene === 'title') {
        updateRankingDisplay();
    }
}

function updateRankingDisplay() {
    // no-op since ranking scene is removed
}

function saveScore(score) {
    let scores = JSON.parse(localStorage.getItem('jinrai_scores') || '[]');
    scores.push(score);
    scores.sort((a,b) => b - a);
    scores = scores.slice(0, 5);
    localStorage.setItem('jinrai_scores', JSON.stringify(scores));
}

function gameLoop(timestamp) {
    Input.update();

    switch (currentScene) {
        case 'title':
            if (Input.isJustPressed('z') || Input.isJustPressed('mouse') || Input.isJustPressed('Escape')) {
                startGame();
            }
            break;
            
        case 'game':
            game.update(timestamp);
            game.draw();
            
            if (game.isGameOver) {
                document.getElementById('gameover-score').innerText = game.score;
                saveScore(game.score);
                switchScene('gameover');
            } else if (game.isClear) {
                saveScore(game.score);
                switchScene('clear');
            }
            break;

        case 'gameover':
        case 'clear':
            if (Input.isJustPressed('z') || Input.isJustPressed('mouse') || Input.isJustPressed('Escape')) {
                switchScene('title'); // or ranking
            }
            break;
    }

    Input.postUpdate();
    requestAnimationId = requestAnimationFrame(gameLoop);
}

function startGame() {
    switchScene('game');
    const canvas = document.getElementById('game-canvas');
    if (!game) {
        game = new Game(canvas);
    }
    game.init();
}

window.onload = () => {
    Input.init();
    switchScene('title');
    requestAnimationId = requestAnimationFrame(gameLoop);
};
