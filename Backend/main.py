import smtplib
from email.message import EmailMessage
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, Boolean, DateTime
from sqlalchemy.orm import sessionmaker, Session
from sqlalchemy.ext.declarative import declarative_base
from apscheduler.schedulers.background import BackgroundScheduler
from datetime import datetime, timedelta
from typing import Optional

engine = create_engine("sqlite:///./calendar.db", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

class TeamDB(Base):
    __tablename__ = "teams"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    created_by = Column(String)

class TeamMemberDB(Base):
    __tablename__ = "team_members"
    id = Column(Integer, primary_key=True, index=True)
    team_id = Column(Integer)
    email = Column(String)
    role = Column(String)

class EventDB(Base):
    __tablename__ = "events"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, index=True)
    start_time = Column(DateTime)
    email = Column(String)
    team_id = Column(Integer, nullable=True)
    reminder_sent = Column(Boolean, default=False)

Base.metadata.create_all(bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def check_and_send_reminders():
    db = SessionLocal()
    now = datetime.now()
    target_time = now + timedelta(minutes=15)
    
    events = db.query(EventDB).filter(
        EventDB.start_time <= target_time,
        EventDB.start_time > now,
        EventDB.reminder_sent == False
    ).all()

    EMAIL_ADDRESS = "manthansomani860@gmail.com"
    EMAIL_PASSWORD = "svfsedsfhybpspbb"
    
    for event in events:
        try:
            msg = EmailMessage()
            msg['Subject'] = f"Reminder: {event.title} starts in 15 minutes!"
            msg['From'] = EMAIL_ADDRESS
            
            if event.team_id:
                members = db.query(TeamMemberDB).filter(TeamMemberDB.team_id == event.team_id).all()
                to_emails = [m.email for m in members]
                msg['To'] = ", ".join(to_emails)
            else:
                msg['To'] = event.email
                
            msg.set_content(f"Hello,\n\nThis is an automated reminder that your event '{event.title}' is scheduled for {event.start_time}.\n\nSee you there!")

            with smtplib.SMTP_SSL('smtp.gmail.com', 465) as smtp:
                smtp.login(EMAIL_ADDRESS, EMAIL_PASSWORD)
                smtp.send_message(msg)
            
            event.reminder_sent = True
            db.commit()
        except Exception:
            pass
    db.close()

@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler = BackgroundScheduler()
    scheduler.add_job(check_and_send_reminders, 'interval', minutes=1)
    scheduler.start()
    yield
    scheduler.shutdown()

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class TeamCreate(BaseModel):
    name: str
    created_by: str

class MemberCreate(BaseModel):
    email: str
    role: str
    requester_email: str

class EventCreate(BaseModel):
    title: str
    start_time: datetime
    email: str
    team_id: Optional[int] = None

class EventResponse(BaseModel):
    id: int
    title: str
    start_time: datetime
    email: str
    team_id: Optional[int]
    
    class Config:
        orm_mode = True

@app.post("/teams/")
def create_team(team: TeamCreate, db: Session = Depends(get_db)):
    db_team = TeamDB(name=team.name, created_by=team.created_by)
    db.add(db_team)
    db.commit()
    db.refresh(db_team)
    
    db_member = TeamMemberDB(team_id=db_team.id, email=team.created_by, role="Administrator")
    db.add(db_member)
    db.commit()
    
    return {
        "id": db_team.id, 
        "name": db_team.name, 
        "created_by": db_team.created_by
    }
    return db_team

@app.post("/teams/{team_id}/members/")
def add_team_member(team_id: int, member: MemberCreate, db: Session = Depends(get_db)):
    requester = db.query(TeamMemberDB).filter(
        TeamMemberDB.team_id == team_id, 
        TeamMemberDB.email == member.requester_email
    ).first()
    
    if not requester or requester.role not in ["Administrator", "Manager"]:
        raise HTTPException(status_code=403, detail="Not authorized to add members")
        
    if requester.role == "Manager" and member.role == "Administrator":
        raise HTTPException(status_code=403, detail="Managers cannot add Administrators")

    db_member = TeamMemberDB(team_id=team_id, email=member.email, role=member.role)
    db.add(db_member)
    db.commit()
    return db_member

@app.post("/events/", response_model=EventResponse)
def create_event(event: EventCreate, db: Session = Depends(get_db)):
    if event.team_id:
        member = db.query(TeamMemberDB).filter(
            TeamMemberDB.team_id == event.team_id, 
            TeamMemberDB.email == event.email
        ).first()
        if not member or member.role in ["Employee", "Viewer"]:
            raise HTTPException(status_code=403, detail="Not authorized to create team events")

    db_event = EventDB(
        title=event.title, 
        start_time=event.start_time, 
        email=event.email,
        team_id=event.team_id
    )
    db.add(db_event)
    db.commit()
    db.refresh(db_event)
    return db_event

@app.delete("/events/{event_id}")
def delete_event(event_id: int, requester_email: str, db: Session = Depends(get_db)):
    event = db.query(EventDB).filter(EventDB.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
        
    if event.team_id:
        member = db.query(TeamMemberDB).filter(
            TeamMemberDB.team_id == event.team_id, 
            TeamMemberDB.email == requester_email
        ).first()
        if not member or member.role not in ["Administrator", "Manager"]:
            raise HTTPException(status_code=403, detail="Not authorized to delete team events")
    else:
        if event.email != requester_email:
            raise HTTPException(status_code=403, detail="Not authorized to delete this event")
            
    db.delete(event)
    db.commit()
    return {"status": "deleted"}

@app.get("/events/")
def get_events(email: str = None, db: Session = Depends(get_db)):
    if not email:
        return db.query(EventDB).all()
        
    user_teams = db.query(TeamMemberDB.team_id).filter(TeamMemberDB.email == email).all()
    team_ids = [t[0] for t in user_teams]
    
    events = db.query(EventDB).filter(
        (EventDB.email == email) | (EventDB.team_id.in_(team_ids))
    ).all()
    return events