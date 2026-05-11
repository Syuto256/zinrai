const Input = {
    keys: {
        ArrowUp: false,
        ArrowDown: false,
        ArrowLeft: false,
        ArrowRight: false,
        w: false,
        a: false,
        s: false,
        d: false,
        z: false,
        x: false,
        c: false,
        Shift: false,
        Escape: false,
        mouse: false,
        1: false,
        2: false,
        3: false,
        4: false,
        q: false,
        e: false,
        ' ': false
    },
    
    prevKeys: {},
    mouseX: 0,
    mouseY: 0,
    rightClick: false,
    prevRightClick: false,
    aimX: 300, // 初期値は画面中央
    aimY: 450,

    init() {
        window.addEventListener('keydown', (e) => {
            if (this.keys.hasOwnProperty(e.key)) {
                this.keys[e.key] = true;
            } else if (this.keys.hasOwnProperty(e.key.toLowerCase())) {
                // handle uppercase Z, X
                this.keys[e.key.toLowerCase()] = true;
            }
        });

        window.addEventListener('keyup', (e) => {
            if (this.keys.hasOwnProperty(e.key)) {
                this.keys[e.key] = false;
            } else if (this.keys.hasOwnProperty(e.key.toLowerCase())) {
                this.keys[e.key.toLowerCase()] = false;
            }
        });

        window.addEventListener('mousemove', (e) => {
            const canvas = document.getElementById('game-canvas');
            if (canvas) {
                const rect = canvas.getBoundingClientRect();
                const scaleX = canvas.width / rect.width;
                const scaleY = canvas.height / rect.height;
                this.mouseX = (e.clientX - rect.left) * scaleX;
                this.mouseY = (e.clientY - rect.top) * scaleY;
                
                // マウスが動いた場合は照準をマウス位置に
                this.aimX = this.mouseX;
                this.aimY = this.mouseY;
            }
        });

        window.addEventListener('contextmenu', (e) => {
            e.preventDefault();
        });

        window.addEventListener('mousedown', (e) => {
            if (e.button === 0) this.keys.mouse = true;
            if (e.button === 2) this.rightClick = true;
        });
        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) this.keys.mouse = false;
            if (e.button === 2) this.rightClick = false;
        });
        window.addEventListener('touchstart', (e) => {
            if (e.touches.length > 0) {
                const touch = e.touches[0];
                const canvas = document.getElementById('game-canvas');
                if (canvas) {
                    const rect = canvas.getBoundingClientRect();
                    const scaleX = canvas.width / rect.width;
                    const scaleY = canvas.height / rect.height;
                    this.mouseX = (touch.clientX - rect.left) * scaleX;
                    this.mouseY = (touch.clientY - rect.top) * scaleY;
                    this.aimX = this.mouseX;
                    this.aimY = this.mouseY;
                }
            }
            this.keys.mouse = true;
        });
        window.addEventListener('touchend', () => {
            this.keys.mouse = false;
        });
    },

    update() {

        // Gamepad support
        const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
        const gp = gamepads[0];
        if (gp) {
            // Left Stick or D-pad for Movement
            this.keys.a = gp.axes[0] < -0.3 || gp.buttons[14].pressed;
            this.keys.d = gp.axes[0] > 0.3 || gp.buttons[15].pressed;
            
            // Right Stick for Aiming
            if (Math.abs(gp.axes[2]) > 0.1 || Math.abs(gp.axes[3]) > 0.1) {
                // スティックの入力量に応じて照準を移動（相対移動）
                this.aimX += gp.axes[2] * 15;
                this.aimY += gp.axes[3] * 15;
                
                // 画面内に制限
                const canvas = document.getElementById('game-canvas');
                if (canvas) {
                    this.aimX = Math.max(0, Math.min(canvas.width, this.aimX));
                    this.aimY = Math.max(0, Math.min(canvas.height, this.aimY));
                }
            }

            // Buttons
            this.keys.z = gp.buttons[7].pressed; // R2/RT for Charge
            this.rightClick = gp.buttons[6].pressed; // L2/LT for Normal Earth
            this.keys.c = gp.buttons[4].pressed; // L1/LB for Giant Earth (長押し用)
            this.keys.x = gp.buttons[1].pressed; // B/Circle for Ignite
            this.keys.Escape = gp.buttons[9].pressed; // Start/Options
            
            // Items
            this.keys['1'] = gp.buttons[12].pressed; // D-Pad Up
            this.keys['2'] = gp.buttons[13].pressed; // D-Pad Down
            this.keys['3'] = gp.buttons[0].pressed; // A/Cross
        }
    },

    isRightJustPressed() {
        return this.rightClick && !this.prevRightClick;
    },

    isJustPressed(key) {
        return this.keys[key] && !this.prevKeys[key];
    },

    postUpdate() {
        this.prevKeys = { ...this.keys };
        this.prevRightClick = this.rightClick;
    }
};
