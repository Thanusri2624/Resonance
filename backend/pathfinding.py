import heapq
import math
import logging
from typing import List, Dict, Tuple, Set, Optional

logger = logging.getLogger(__name__)

def haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculate the great circle distance between two points 
    on the earth (specified in decimal degrees).
    Returns distance in kilometers.
    """
    try:
        R = 6371.0  # Earth radius in kilometers
        dLat = math.radians(lat2 - lat1)
        dLon = math.radians(lon2 - lon1)
        a = (math.sin(dLat / 2)**2 + 
             math.cos(math.radians(lat1)) * 
             math.cos(math.radians(lat2)) * 
             math.sin(dLon / 2)**2)
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
        return R * c
    except Exception as e:
        logger.error(f"Error calculating haversine distance: {e}")
        return float('inf')

def get_shortest_path(nodes: Dict[str, dict], edges: List[dict], start_node_id: str, 
                     end_node_id: str, avoid_nodes: Set[str] = None) -> Tuple[List[str], float]:
    """
    Find shortest path between two nodes using Dijkstra's algorithm.
    
    Args:
        nodes: dict of node_id -> {'lat': float, 'lng': float}
        edges: list of {'from_node_id': str, 'to_node_id': str, 'distance_km': float}
        start_node_id: starting node ID
        end_node_id: destination node ID
        avoid_nodes: set of node_ids that are in red zones and must be avoided
        
    Returns:
        (path_of_node_ids, total_distance)
    """
    if avoid_nodes is None:
        avoid_nodes = set()
    
    # Validate inputs
    if not nodes or not edges:
        logger.error("Empty nodes or edges provided")
        return ([], float('inf'))
    
    if start_node_id not in nodes:
        logger.error(f"Start node {start_node_id} not found in nodes")
        return ([], float('inf'))
    
    if end_node_id not in nodes:
        logger.error(f"End node {end_node_id} not found in nodes")
        return ([], float('inf'))
        
    if start_node_id == end_node_id:
        return ([start_node_id], 0.0)
    
    try:
        # Build adjacency list
        graph = {node_id: [] for node_id in nodes.keys()}
        for edge in edges:
            u = edge.get('from_node_id')
            v = edge.get('to_node_id')
            d = edge.get('distance_km', 0)
            
            if not u or not v or d < 0:
                logger.warning(f"Invalid edge: {edge}")
                continue
            
            # Undirected graph assumed
            if u in graph and v in graph:
                graph[u].append((v, d))
                graph[v].append((u, d))
        
        # Dijkstra's algorithm
        queue = [(0.0, start_node_id)]
        distances = {node_id: float('inf') for node_id in nodes.keys()}
        distances[start_node_id] = 0.0
        previous = {node_id: None for node_id in nodes.keys()}
        visited = set()
        
        while queue:
            current_distance, current_node = heapq.heappop(queue)
            
            if current_node in visited:
                continue
            
            visited.add(current_node)
            
            if current_node == end_node_id:
                break
                
            for neighbor, weight in graph.get(current_node, []):
                if neighbor in visited:
                    continue
                
                # Skip nodes in avoid_nodes (except start and end)
                if (neighbor in avoid_nodes and 
                    neighbor != end_node_id and 
                    neighbor != start_node_id):
                    continue
                    
                distance = current_distance + weight
                if distance < distances[neighbor]:
                    distances[neighbor] = distance
                    previous[neighbor] = current_node
                    heapq.heappush(queue, (distance, neighbor))
                    
        # Reconstruct path
        path = []
        curr = end_node_id
        
        if distances[end_node_id] == float('inf'):
            logger.warning(f"No path found from {start_node_id} to {end_node_id}")
            return ([], float('inf'))
            
        while curr is not None:
            path.insert(0, curr)
            curr = previous[curr]
            
        return (path, distances[end_node_id])
        
    except Exception as e:
        logger.error(f"Error in pathfinding: {e}")
        return ([], float('inf'))

def find_nearest_node(lat: float, lng: float, nodes: Dict[str, dict]) -> Optional[str]:
    """
    Find the nearest node to given coordinates.
    
    Args:
        lat: latitude
        lng: longitude
        nodes: dict of node_id -> {'lat': float, 'lng': float}
        
    Returns:
        nearest node ID or None if no nodes available
    """
    if not nodes:
        logger.error("No nodes provided for nearest node search")
        return None
    
    try:
        nearest_id = None
        min_dist = float('inf')
        
        for node_id, data in nodes.items():
            if 'lat' not in data or 'lng' not in data:
                logger.warning(f"Node {node_id} missing coordinates")
                continue
                
            try:
                dist = haversine(lat, lng, data['lat'], data['lng'])
                if dist < min_dist:
                    min_dist = dist
                    nearest_id = node_id
            except Exception as e:
                logger.warning(f"Error calculating distance to node {node_id}: {e}")
                continue
                
        return nearest_id
        
    except Exception as e:
        logger.error(f"Error finding nearest node: {e}")
        return None

def validate_coordinates(lat: float, lng: float) -> bool:
    """Validate latitude and longitude values."""
    try:
        return -90 <= lat <= 90 and -180 <= lng <= 180
    except (TypeError, ValueError):
        return False
