from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, Float, DateTime
from sqlalchemy.orm import relationship
import datetime

from database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    gender = Column(String)
    age = Column(Integer)
    disabled = Column(Boolean, default=False)
    phone = Column(String, unique=True, index=True)
    password = Column(String)
    job = Column(String)
    role = Column(String) # "citizen", "rescue", "admin"
    location_lat = Column(Float, nullable=True)
    location_lng = Column(Float, nullable=True)
    needs_rescue = Column(Boolean, default=False)

    family_members = relationship("FamilyMember", back_populates="user")
    rescue_assignments_as_rescuer = relationship("RescueAssignment", foreign_keys="RescueAssignment.rescue_user_id", back_populates="rescuer")
    rescue_assignments_as_citizen = relationship("RescueAssignment", foreign_keys="RescueAssignment.citizen_user_id", back_populates="citizen")

class FamilyMember(Base):
    __tablename__ = "family_members"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    name = Column(String)
    age = Column(Integer)

    user = relationship("User", back_populates="family_members")

class Hospital(Base):
    __tablename__ = "hospitals"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    lat = Column(Float)
    lng = Column(Float)

class Shelter(Base):
    __tablename__ = "shelters"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    lat = Column(Float)
    lng = Column(Float)
    type = Column(String) # food, medical, general
    created_by_admin_id = Column(Integer, ForeignKey("users.id"))

class RoadNode(Base):
    __tablename__ = "road_nodes"

    id = Column(String, primary_key=True, index=True) # string IDs to match predefined graph
    name = Column(String)
    lat = Column(Float)
    lng = Column(Float)

class RoadEdge(Base):
    __tablename__ = "road_edges"

    id = Column(Integer, primary_key=True, index=True)
    from_node_id = Column(String, ForeignKey("road_nodes.id"))
    to_node_id = Column(String, ForeignKey("road_nodes.id"))
    distance_km = Column(Float)

class RiskScore(Base):
    __tablename__ = "risk_scores"

    id = Column(Integer, primary_key=True, index=True)
    zone_id = Column(String, index=True) # E.g., 'vizag_coast'
    hazard = Column(String) # cyclone, flood, earthquake, landslide
    horizon = Column(String) # 1hr, 12hr, 24hr
    score = Column(Float) # 0 to 1
    computed_at = Column(DateTime, default=datetime.datetime.utcnow)

class RescueAssignment(Base):
    __tablename__ = "rescue_assignments"

    id = Column(Integer, primary_key=True, index=True)
    rescue_user_id = Column(Integer, ForeignKey("users.id"))
    citizen_user_id = Column(Integer, ForeignKey("users.id"))
    status = Column(String) # "assigned", "collected", "completed"

    rescuer = relationship("User", foreign_keys=[rescue_user_id], back_populates="rescue_assignments_as_rescuer")
    citizen = relationship("User", foreign_keys=[citizen_user_id], back_populates="rescue_assignments_as_citizen")

class EmergencyEvent(Base):
    __tablename__ = "emergency_events"

    id = Column(Integer, primary_key=True, index=True)
    hazard = Column(String)
    zone_id = Column(String)
    started_at = Column(DateTime, default=datetime.datetime.utcnow)
    ended_at = Column(DateTime, nullable=True)
