from sqlalchemy.orm import Session
from models import Hospital, RoadNode, RoadEdge, User, Shelter
from pathfinding import haversine
from auth import get_password_hash

MOCK_HOSPITALS = [
    {"name": "KGH Visakhapatnam", "lat": 17.7126, "lng": 83.3101},
    {"name": "AIIMS Mangalagiri", "lat": 16.4252, "lng": 80.5739},
    {"name": "SVR Ruia Tirupati", "lat": 13.6358, "lng": 79.4079},
    {"name": "GGH Guntur", "lat": 16.3025, "lng": 80.4439},
    {"name": "GGH Kakinada", "lat": 16.9458, "lng": 82.2359},
    {"name": "VIMS Visakhapatnam", "lat": 17.7656, "lng": 83.3323},
    {"name": "Apollo Hospitals Visakhapatnam", "lat": 17.7314, "lng": 83.3150},
    {"name": "Narayana Medical College Nellore", "lat": 14.4172, "lng": 79.9705},
    {"name": "RIMS Srikakulam", "lat": 18.2831, "lng": 83.8967},
    {"name": "GGH Kurnool", "lat": 15.8281, "lng": 78.0373},
]

MOCK_NODES = {
    "vizag": {"name": "Visakhapatnam", "lat": 17.6868, "lng": 83.2185},
    "kakinada": {"name": "Kakinada", "lat": 16.9891, "lng": 82.2475},
    "rajahmundry": {"name": "Rajahmundry", "lat": 17.0005, "lng": 81.8040},
    "eluru": {"name": "Eluru", "lat": 16.7107, "lng": 81.1031},
    "vijayawada": {"name": "Vijayawada", "lat": 16.5062, "lng": 80.6480},
    "guntur": {"name": "Guntur", "lat": 16.3067, "lng": 80.4365},
    "ongole": {"name": "Ongole", "lat": 15.5057, "lng": 80.0499},
    "nellore": {"name": "Nellore", "lat": 14.4426, "lng": 79.9865},
    "tirupati": {"name": "Tirupati", "lat": 13.6288, "lng": 79.4192},
    "chittoor": {"name": "Chittoor", "lat": 13.2172, "lng": 79.1003},
    "kadapa": {"name": "Kadapa", "lat": 14.4673, "lng": 78.8242},
    "kurnool": {"name": "Kurnool", "lat": 15.8281, "lng": 78.0373},
    "anantapur": {"name": "Anantapur", "lat": 14.6819, "lng": 77.6006},
    "srikakulam": {"name": "Srikakulam", "lat": 18.2949, "lng": 83.8938},
    "vizianagaram": {"name": "Vizianagaram", "lat": 18.1067, "lng": 83.3956},
}

MOCK_EDGES = [
    ("srikakulam", "vizianagaram"),
    ("vizianagaram", "vizag"),
    ("vizag", "kakinada"),
    ("kakinada", "rajahmundry"),
    ("rajahmundry", "eluru"),
    ("eluru", "vijayawada"),
    ("vijayawada", "guntur"),
    ("guntur", "ongole"),
    ("ongole", "nellore"),
    ("nellore", "tirupati"),
    ("tirupati", "chittoor"),
    ("nellore", "kadapa"),
    ("kadapa", "kurnool"),
    ("kurnool", "anantapur"),
    ("kadapa", "anantapur"),
    ("guntur", "kurnool"),
]

def load_initial_data(db: Session):
    # Check if admin exists
    admin = db.query(User).filter(User.phone == "admin").first()
    if not admin:
        admin = User(
            name="Admin User",
            phone="admin",
            password=get_password_hash("1234"),  # Hash the password
            role="admin",
            job="Administrator",
            gender="Other",
            age=30,
            disabled=False,
            location_lat=16.5062, # Vijayawada
            location_lng=80.6480,
            needs_rescue=False
        )
        db.add(admin)
        db.commit()
    else:
        # Migration: Update existing admin password if it's not hashed
        if admin.password == "1234":  # Plain text password
            admin.password = get_password_hash("1234")
            db.commit()

    # Migrate existing users with plain text passwords
    users_to_migrate = db.query(User).all()
    for user in users_to_migrate:
        # Check if password is already hashed (bcrypt hashes start with $2b$)
        if user.password and not user.password.startswith("$2b$"):
            user.password = get_password_hash(user.password)
    
    if users_to_migrate:
        db.commit()

    # Load hospitals
    if db.query(Hospital).count() == 0:
        for h in MOCK_HOSPITALS:
            db.add(Hospital(**h))
        db.commit()

    # Load nodes
    if db.query(RoadNode).count() == 0:
        for nid, data in MOCK_NODES.items():
            db.add(RoadNode(id=nid, **data))
        db.commit()

    # Load edges
    if db.query(RoadEdge).count() == 0:
        for u, v in MOCK_EDGES:
            n1 = MOCK_NODES[u]
            n2 = MOCK_NODES[v]
            dist = haversine(n1['lat'], n1['lng'], n2['lat'], n2['lng'])
            db.add(RoadEdge(from_node_id=u, to_node_id=v, distance_km=dist))
            db.add(RoadEdge(from_node_id=v, to_node_id=u, distance_km=dist)) # bidirectional
        db.commit()
