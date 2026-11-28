package org.civicresponse.hub.realtime;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class IncidentEventListener {
    private final IncidentWebSocketHandler webSocketHandler;

    public IncidentEventListener(IncidentWebSocketHandler webSocketHandler) {
        this.webSocketHandler = webSocketHandler;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void publishAfterCommit(IncidentChangedEvent event) {
        webSocketHandler.publish(event.type(), event.incident().publicView());
    }
}
