import { _decorator, Component, Node, Vec3, tween, NodeEventType, EventTouch, Enum, game, UITransform } from 'cc';
const { ccclass, property } = _decorator;
import { CarType } from './Types';

@ccclass('Car')
export class Car extends Component
{
    @property({ type: Enum(CarType) }) public carType: CarType = CarType.Red;
    @property(Node) private targetParkingSpot: Node | null = null;

    public speed: number = 300;

    private _isPathValid: boolean = false;
    private _pathPoints: Vec3[] = [];
    private _isInteractable: boolean = true;

    public onLoad(): void
    {
        this.node.on(NodeEventType.TOUCH_START, this.onCarTouch, this);
    }

    public enableInteraction(enabled: boolean): void
    {
        this._isInteractable = enabled;
    }

    public setPath(points: Vec3[]): void
    {
        this._pathPoints = points;
    }

    public validatePathEnd(endPoint: Vec3): boolean
    {
        if (!this.targetParkingSpot) return false;

        const spotWorldPos = this.targetParkingSpot.getWorldPosition();
        const distance = Vec3.distance(endPoint, spotWorldPos);
        const isValid = distance < 80;

        this._isPathValid = isValid;
        return isValid;
    }

    public startMoving(): void {
        if (this._pathPoints.length === 0) return;

        this._isInteractable = false;

        this.node.setWorldPosition(this._pathPoints[0]);

        const parent = this.node.parent;
        const uiTransform = parent?.getComponent(UITransform);

        const localPath = this._pathPoints.map(worldPoint => { return uiTransform?.convertToNodeSpaceAR(worldPoint) ?? worldPoint; });

        const steps = [];
        for (let i = 1; i < localPath.length; i++) {
            const startPos = localPath[i - 1];
            const endPos = localPath[i];
            const duration = Vec3.distance(startPos, endPos) / this.speed;

            steps.push(tween(this.node).to(duration, { position: endPos }));
        }

        tween(this.node)
            .sequence(...steps)
            .call(() => { (game as any).emit('carArrived', this); })
            .start();
    }

    public get isPathValid(): boolean { return this._isPathValid; }
    public get isInteractable(): boolean { return this._isInteractable; }

    private onCarTouch(event: EventTouch): void
    {
        if (!this._isInteractable) return;

        event.propagationStopped = true;

        if (!this.targetParkingSpot) return;

        (game as any).emit('carDrawStart', this, event);
        (game as any).emit('resetInactivityTimer');
    }   
}