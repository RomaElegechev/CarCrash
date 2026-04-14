import { _decorator, Component, Node, tween, Vec3, Button, game, input, Input, UIOpacity } from 'cc';
import { Car } from './Car';
const { ccclass, property } = _decorator;

@ccclass('GameManager')
export class GameManager extends Component
{
    @property(Node) private redCarNode: Node | null = null;
    @property(Node) private yellowCarNode: Node | null = null;
    @property(Node) private failScreen: Node | null = null;
    @property(Node) private finalScreen: Node | null = null;
    @property(Node) private playButton: Node | null = null;
    @property private collisionTime: number = 2.0;

    private redCar: Car | null = null;
    private yellowCar: Car | null = null;
    private completedCars: Set<Car> = new Set();
    private isGameFinished: boolean = false;

    private inactivityLimit: number = 20.0;
    private inactivityCounter: number = 0.0;
    private isGameActive: boolean = false;

    public start() : void
    {
        this.redCar = this.redCarNode.getComponent(Car);
        this.yellowCar = this.yellowCarNode.getComponent(Car);

        this.resetGame();
        this.setupListeners();
        this.resetInactivityTimer();
    }

    public update(dt: number) : void
    {
        if (!this.isGameActive || this.isGameFinished) return;

        this.inactivityCounter += dt;
        if (this.inactivityCounter >= this.inactivityLimit)
        {
            this.isGameActive = false;
            this.showFinalScreen();
        }
    }

    private setupListeners() : void
    {
        (game as any).on('pathCompleted', this.onPathCompleted, this);
        (game as any).on('carArrived', this.onCarArrived, this);
        (game as any).on('resetInactivityTimer', this.resetInactivityTimer, this);

        if (this.playButton)
        {
            const btn = this.playButton.getComponent(Button);
            btn?.node.on(Button.EventType.CLICK, this.onPlayClick, this);
        }
        input.on(Input.EventType.TOUCH_START, this.resetInactivityTimer, this);
    }

    private resetInactivityTimer() : void
    {
        this.inactivityCounter = 0.0;
        this.isGameActive = true;
    }

    private resetGame() : void
    {
        this.isGameFinished = false;
        this.completedCars.clear();

        if (this.failScreen) this.failScreen.active = false;
        if (this.finalScreen) this.finalScreen.active = false;

        if (this.redCar) this.redCar.enableInteraction(true);
        if (this.yellowCar) this.yellowCar.enableInteraction(true);

        this.resetInactivityTimer();
    }

    private onPathCompleted(car: Car) : void
    {
        this.completedCars.add(car);

        if (this.completedCars.size === 2) this.startCarsMovement();
    }

    private intersectSegments(p1: Vec3, p2: Vec3, p3: Vec3, p4: Vec3): Vec3 | null
    {
        const x1 = p1.x, y1 = p1.y;
        const x2 = p2.x, y2 = p2.y;
        const x3 = p3.x, y3 = p3.y;
        const x4 = p4.x, y4 = p4.y;

        const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
        if (Math.abs(denom) < 0.001) return null; 

        const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
        const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;

        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return new Vec3(x1 + t * (x2 - x1), y1 + t * (y2 - y1), 0);

        return null;
    }

    private findPathIntersection(path1: Vec3[], path2: Vec3[]): Vec3 | null
    {
        for (let i = 0; i < path1.length - 1; i++)
        {
            for (let j = 0; j < path2.length - 1; j++)
            {
                const p = this.intersectSegments(path1[i], path1[i + 1], path2[j], path2[j + 1]);
                if (p) return p;
            }
        }

        return null;
    }

    private distanceAlongPath(path: Vec3[], target: Vec3): number
    {
        if (path.length < 2) return 0;

        let bestDist = Vec3.distance(path[0], target);
        let bestIdx = 0;

        for (let i = 1; i < path.length; i++)
        {
            const d = Vec3.distance(path[i], target);
            if (d < bestDist)
            {
                bestDist = d;
                bestIdx = i;
            }
        }

        let dist = 0;
        for (let i = 1; i <= bestIdx; i++) dist += Vec3.distance(path[i - 1], path[i]);

        return dist;
    }

    private startCarsMovement() : void
    {
        if (!this.redCar || !this.yellowCar) return;

        const redPath = (this.redCar as any)._pathPoints as Vec3[];
        const yellowPath = (this.yellowCar as any)._pathPoints as Vec3[];

        if (redPath.length < 2 || yellowPath.length < 2)
        {
            this.redCar.startMoving();
            this.yellowCar.startMoving();
            return;
        }

        const intersection = this.findPathIntersection(redPath, yellowPath);
        if (!intersection)
        {
            this.redCar.startMoving();
            this.yellowCar.startMoving();
            return;
        }

        const redDist = this.distanceAlongPath(redPath, intersection);
        const yellowDist = this.distanceAlongPath(yellowPath, intersection);

        if (redDist <= 0 || yellowDist <= 0)
        {
            this.redCar.startMoving();
            this.yellowCar.startMoving();
            return;
        }

        const redSpeed = redDist / this.collisionTime;
        const yellowSpeed = yellowDist / this.collisionTime;

        this.redCar.speed = redSpeed;
        this.yellowCar.speed = yellowSpeed;

        this.redCar.startMoving();
        this.yellowCar.startMoving();

        this.scheduleOnce(() => {
            if (!this.isGameFinished) this.showFailScreen(); }, this.collisionTime);
    }

    private onCarArrived(car: Car) : void
    {
        if (!this.isGameFinished) this.showFailScreen();
    }

    private showFailScreen() : void
    {
        if (this.isGameFinished || !this.failScreen) return;

        this.isGameFinished = true;
        this.isGameActive = false;

        if (this.failScreen)
        {
            this.failScreen.active = true;
            this.failScreen.setScale(0, 0, 1);
            tween(this.failScreen)
                .to(0.3, { scale: new Vec3(0.5, 0.5, 0.5) })
                .delay(1)
                .to(0.3, { scale: new Vec3(0, 0, 0) })
                .call(() => {
                    this.failScreen!.active = false;
                    this.showFinalScreen(); })
                .start();
        }
    }

    private showFinalScreen() : void
    {
        if (!this.finalScreen) return;

        this.finalScreen.active = true;
        this.isGameActive = false;

        const overlay = this.finalScreen.getChildByName('Overlay');
        const logo = this.finalScreen.getChildByName('Logo');
        const button = this.finalScreen.getChildByName('PlayButton');

        if (overlay)
        {
            let uiOpacity = overlay.getComponent(UIOpacity);
            if (!uiOpacity) uiOpacity = overlay.addComponent(UIOpacity);
            uiOpacity.opacity = 0;
            tween(uiOpacity).to(0.5, { opacity: 255 }).start();
        }

        if (logo)
        {
            logo.setScale(0, 0, 1);
            tween(logo).to(0.5, { scale: new Vec3(0.5, 0.5, 0.5) }).start();
        }

        if (button)
        {
            button.setScale(0, 0, 1);
            tween(button).to(0.5, { scale: new Vec3(0.5, 0.5, 0.5) }).start();
        }
    }

    private onPlayClick() : void
    {
        window.open('https://roasup.com', '_blank');
    }

    public onDestroy() : void
    {
        (game as any).off('pathCompleted', this.onPathCompleted, this);
        (game as any).off('carArrived', this.onCarArrived, this);
        (game as any).off('resetInactivityTimer', this.resetInactivityTimer, this);

        input.off(Input.EventType.TOUCH_START, this.resetInactivityTimer, this);
    }
}