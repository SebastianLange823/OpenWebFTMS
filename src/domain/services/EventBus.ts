import type { DomainEvent, DomainEventHandler, DomainEventType } from "../entities/DomainEvents";

type InternalListener = (event: DomainEvent) => void;

export class EventBus {
  private readonly listeners = new Map<DomainEventType, Set<InternalListener>>();

  subscribe<T extends DomainEventType>(
    eventType: T,
    handler: DomainEventHandler<T>,
  ): () => void {
    const existing = this.listeners.get(eventType) ?? new Set<InternalListener>();
    const wrapped: InternalListener = (event) => {
      if (event.type === eventType) {
        handler(event as Extract<DomainEvent, { readonly type: T }>);
      }
    };
    existing.add(wrapped);
    this.listeners.set(eventType, existing);

    return () => {
      existing.delete(wrapped);
    };
  }

  publish(event: DomainEvent): void {
    const handlers = this.listeners.get(event.type);
    if (!handlers) {
      return;
    }
    for (const handler of handlers) {
      handler(event);
    }
  }
}
