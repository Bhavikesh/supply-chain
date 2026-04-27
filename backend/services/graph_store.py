import os
from typing import Any

from neo4j import GraphDatabase


class Neo4jGraphStore:
    def __init__(self) -> None:
        self.uri = (os.getenv("NEO4J_URI") or "").strip()
        self.user = (os.getenv("NEO4J_USER") or "").strip()
        self.password = (os.getenv("NEO4J_PASSWORD") or "").strip()
        self._driver = None

        if self.uri and self.user and self.password:
            try:
                self._driver = GraphDatabase.driver(
                    self.uri,
                    auth=(self.user, self.password),
                    connection_timeout=1.0,
                )
            except Exception:
                self._driver = None

    @property
    def enabled(self) -> bool:
        return self._driver is not None

    def ping(self) -> bool:
        if not self.enabled:
            return False
        try:
            with self._driver.session() as session:
                session.run("RETURN 1").single()
            return True
        except Exception:
            return False

    def ensure_seed(self, nodes: list[dict[str, Any]], edges: list[dict[str, Any]]) -> None:
        if not self.enabled:
            return

        with self._driver.session() as session:
            existing = session.run("MATCH (n:SupplyNode) RETURN count(n) AS count").single()
            if existing and existing.get("count", 0) > 0:
                return

            for node in nodes:
                session.run(
                    """
                    MERGE (n:SupplyNode {id: $id})
                    SET n.name = $name,
                        n.type = $type,
                        n.product = $product,
                        n.inventory = $inventory,
                        n.production_time = $production_time
                    """,
                    **node,
                )

            for edge in edges:
                session.run(
                    """
                    MATCH (s:SupplyNode {id: $source_node})
                    MATCH (t:SupplyNode {id: $target_node})
                    MERGE (s)-[r:SUPPLIES_TO]->(t)
                    SET r.transport_time = $transport_time
                    """,
                    **edge,
                )

    def get_graph(self) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        if not self.enabled:
            return [], []

        with self._driver.session() as session:
            node_records = session.run(
                """
                MATCH (n:SupplyNode)
                RETURN n.id AS id,
                       n.name AS name,
                       n.type AS type,
                       n.product AS product,
                       n.inventory AS inventory,
                       n.production_time AS production_time
                ORDER BY n.id
                """
            )
            nodes = [dict(record) for record in node_records]

            edge_records = session.run(
                """
                MATCH (s:SupplyNode)-[r:SUPPLIES_TO]->(t:SupplyNode)
                RETURN s.id AS source_node,
                       t.id AS target_node,
                       r.transport_time AS transport_time
                ORDER BY source_node, target_node
                """
            )
            edges = [dict(record) for record in edge_records]

        return nodes, edges


graph_store = Neo4jGraphStore()
