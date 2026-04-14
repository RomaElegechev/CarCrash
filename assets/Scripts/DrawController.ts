import { _decorator, Component, Graphics, Color, EventTouch, Node, Vec3, tween, game, UITransform, NodeEventType } from 'cc';
import { Car } from './Car';
import { CarType } from './Types';
const { ccclass, property } = _decorator;

interface CompletedPath
{
    points: Vec3[];   
    color: Color;
}

@ccclass('DrawController')
export class DrawController extends Component
{
    @property(Node) private handHintNode: Node | null = null;
    @property(Node) private redParkingSpot: Node | null = null;

    private graphics: Graphics | null = null;
    private uiTransform: UITransform | null = null;
    private isDrawing: boolean = false;
    private currentCar: Car | null = null;
    private currentColor: Color = Color.RED;
    private pathPoints: Vec3[] = [];           
    private startCarWorldPos: Vec3 = new Vec3();
    private startTouchWorldPos: Vec3 = new Vec3();
    private isHandHidden: boolean = false;
    private completedPaths: CompletedPath[] = [];

    public onLoad(): void
    {
        this.graphics = this.node.getComponent(Graphics);
        this.uiTransform = this.node.getComponent(UITransform);

        const canvas = this.node.parent?.getComponent(UITransform);
        this.uiTransform!.setContentSize(canvas.contentSize);

        this.node.on(NodeEventType.TOUCH_START, this.onTouchStart, this);
        this.node.on(NodeEventType.TOUCH_MOVE, this.onTouchMove, this);
        this.node.on(NodeEventType.TOUCH_END, this.onTouchEnd, this);
        this.node.on(NodeEventType.TOUCH_CANCEL, this.onTouchEnd, this);

        (game as any).on('carDrawStart', this.onCarDrawStart, this);

        this.animateHand();
    }

    public onTouchMove(event: EventTouch): void {
        if (!this.isDrawing || !this.currentCar) return;

        (game as any).emit('resetInactivityTimer');

        const touchWorldPos = new Vec3(event.getUILocation().x, event.getUILocation().y, 0);

        const delta = new Vec3(
            touchWorldPos.x - this.startTouchWorldPos.x,
            touchWorldPos.y - this.startTouchWorldPos.y,
            0);

        const newWorldPoint = new Vec3(
            this.startCarWorldPos.x + delta.x,
            this.startCarWorldPos.y + delta.y,
            0);

        this.pathPoints.push(newWorldPoint);

        const localPoint = this.worldToLocal(newWorldPoint);
        this.graphics!.lineTo(localPoint.x, localPoint.y);
        this.graphics!.stroke();
    }

    public onTouchEnd(event: EventTouch): void {
        if (!this.isDrawing || !this.currentCar) return;

        this.isDrawing = false;
        (game as any).emit('resetInactivityTimer');

        const touchWorldPos = new Vec3(event.getUILocation().x, event.getUILocation().y, 0);
        const delta = new Vec3(
            touchWorldPos.x - this.startTouchWorldPos.x,
            touchWorldPos.y - this.startTouchWorldPos.y,
            0);
        const endWorldPoint = new Vec3(
            this.startCarWorldPos.x + delta.x,
            this.startCarWorldPos.y + delta.y,
            0);

        this.pathPoints.push(endWorldPoint);

        const isValid = this.currentCar.validatePathEnd(endWorldPoint);

        if (isValid) {
            this.currentCar.setPath(this.pathPoints);
            this.currentCar.enableInteraction(false);

            this.completedPaths.push({
                points: [...this.pathPoints],
                color: this.currentColor
            });

            (game as any).emit('pathCompleted', this.currentCar);
        }
        else {
            this.graphics!.clear();
            this.redrawCompletedPaths();
        }

        this.currentCar = null;
        this.pathPoints = [];
    }

    private onTouchStart(event: EventTouch): void
    {
        event.preventSwallow = true;
    }

    private animateHand(): void
    {
        if (!this.handHintNode || !this.redParkingSpot) return;

        const startPos = this.handHintNode.getPosition();
        const targetPos = this.redParkingSpot.getPosition();

        tween(this.handHintNode)
            .to(1, { position: targetPos })
            .to(1, { position: startPos })
            .union()
            .repeatForever()
            .start();
    }

    private worldToLocal(worldPos: Vec3): Vec3
    {
        return this.uiTransform!.convertToNodeSpaceAR(worldPos);
    }

    private redrawCompletedPaths(): void
    {
        for (const path of this.completedPaths)
        {
            if (path.points.length === 0) continue;

            this.graphics!.strokeColor = path.color;
            this.graphics!.lineWidth = 8;
            const localStart = this.worldToLocal(path.points[0]);
            this.graphics!.moveTo(localStart.x, localStart.y);

            for (let i = 1; i < path.points.length; i++)
            {
                const localPt = this.worldToLocal(path.points[i]);
                this.graphics!.lineTo(localPt.x, localPt.y);
            }

            this.graphics!.stroke();
        }
    }

    private onCarDrawStart(car: Car, event: EventTouch): void
    {
        if (this.isDrawing) return;

        this.currentCar = car;
        this.currentColor = car.carType === CarType.Red ? Color.RED : new Color(255, 200, 65);
        this.isDrawing = true;
        this.pathPoints = [];

        if (!this.isHandHidden) this.hideHandHint();

        this.graphics!.clear();
        this.redrawCompletedPaths();

        this.graphics!.strokeColor = this.currentColor;
        this.graphics!.lineWidth = 8;

        this.startCarWorldPos = car.node.getWorldPosition();

        const touchUIPos = new Vec3(event.getUILocation().x, event.getUILocation().y, 0);
        this.startTouchWorldPos = touchUIPos.clone();

        this.pathPoints.push(this.startCarWorldPos.clone());

        const localStart = this.worldToLocal(this.startCarWorldPos);
        this.graphics!.moveTo(localStart.x, localStart.y);
        this.graphics!.circle(localStart.x, localStart.y, 5);
        this.graphics!.stroke();
        this.graphics!.moveTo(localStart.x, localStart.y);
    }

    private hideHandHint(): void
    {
        if (!this.handHintNode) return;

        tween(this.handHintNode).stop();
        tween(this.handHintNode)
            .to(0.3, { scale: new Vec3(0, 0, 0) })
            .call(() => this.handHintNode!.active = false)
            .start();

        this.isHandHidden = true;
    }

    public onDestroy(): void
    {
        this.node.off(NodeEventType.TOUCH_START, this.onTouchStart, this);
        this.node.off(NodeEventType.TOUCH_MOVE, this.onTouchMove, this);
        this.node.off(NodeEventType.TOUCH_END, this.onTouchEnd, this);
        this.node.off(NodeEventType.TOUCH_CANCEL, this.onTouchEnd, this);

        (game as any).off('carDrawStart', this.onCarDrawStart, this);
    }
}