import React, { useState, useEffect } from 'react'
import { Calendar, momentLocalizer } from 'react-big-calendar'
import moment from 'moment'
import axios from 'axios'
import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google'
import 'react-big-calendar/lib/css/react-big-calendar.css'

const localizer = momentLocalizer(moment)
const GOOGLE_CLIENT_ID = "742040577170-jer76r8joofljjk6e96b6vtv080hd39r.apps.googleusercontent.com"
const BACKEND_URL = "https://calender-backend-3r48.onrender.com"

function Main() {
  const [events, setEvents] = useState([])
  const [currentDate, setCurrentDate] = useState(new Date())
  const [user, setUser] = useState(null)
  const [accessToken, setAccessToken] = useState(null)
  
  const [formData, setFormData] = useState({ title: '', start_time: '', email: '', team_id: '' })
  const [teamName, setTeamName] = useState('')
  const [memberData, setMemberData] = useState({ team_id: '', email: '', role: 'Viewer' })

  useEffect(() => {
    if (user) {
      fetchEvents()
    }
  }, [user])

  const fetchEvents = async () => {
    try {
      const response = await axios.get(`${BACKEND_URL}/events/?email=${user.email}`)
      const formattedEvents = response.data.map(event => ({
        id: event.id,
        title: event.title + (event.team_id ? ` (Team ${event.team_id})` : ''),
        start: new Date(event.start_time),
        end: new Date(new Date(event.start_time).getTime() + 60 * 60 * 1000), 
        email: event.email
      }))
      setEvents(formattedEvents)
    } catch (error) {
      console.error(error)
    }
  }

  const handleEventSubmit = async (e) => {
    e.preventDefault()
    try {
      await axios.post(`${BACKEND_URL}/events/`, {
        title: formData.title,
        start_time: formData.start_time, 
        email: formData.email,
        team_id: formData.team_id ? parseInt(formData.team_id) : null
      })

      if (accessToken) {
        const startStr = new Date(formData.start_time).toISOString()
        const endStr = new Date(new Date(formData.start_time).getTime() + 60 * 60 * 1000).toISOString()
        
        await axios.post('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
          summary: formData.title,
          start: { dateTime: startStr },
          end: { dateTime: endStr }
        }, {
          headers: { Authorization: `Bearer ${accessToken}` }
        })
      }

      fetchEvents() 
      setFormData({ title: '', start_time: '', email: user.email, team_id: '' })
      alert("Success! Event added to your App and your real Google Calendar.")
    } catch (error) {
      alert("Error: Check permissions or team roles.")
    }
  }

  const handleTeamSubmit = async (e) => {
    e.preventDefault()
    try {
      const res = await axios.post(`${BACKEND_URL}/teams/`, {
        name: teamName,
        created_by: user.email
      })
      alert(`Team Created! Your Team ID is: ${res.data.id}`)
      setTeamName('')
    } catch (error) {
      console.error(error)
    }
  }

  const handleMemberSubmit = async (e) => {
    e.preventDefault()
    try {
      await axios.post(`${BACKEND_URL}/teams/${memberData.team_id}/members/`, {
        email: memberData.email,
        role: memberData.role,
        requester_email: user.email
      })
      alert("Team member added successfully!")
      setMemberData({ team_id: '', email: '', role: 'Viewer' })
    } catch (error) {
      alert("Error: Not authorized.")
    }
  }

  const login = useGoogleLogin({
    onSuccess: async (response) => {
      setAccessToken(response.access_token)
      try {
        const res = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${response.access_token}` }
        })
        setUser(res.data)
        setFormData(prev => ({ ...prev, email: res.data.email }))
      } catch (err) {
        console.error(err)
      }
    },
    scope: 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email'
  })

  return (
    <div style={{ padding: '20px', fontFamily: 'sans-serif' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2>My Calendar App</h2>
        
        {!user ? (
          <button onClick={() => login()} style={{ padding: '10px 20px', fontSize: '16px', cursor: 'pointer', backgroundColor: '#4285F4', color: 'white', border: 'none', borderRadius: '5px' }}>
            Sign in with Google
          </button>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <img src={user.picture} alt="Profile" style={{ width: '40px', borderRadius: '50%' }} />
            <span>Welcome, <strong>{user.name}</strong>!</span>
            <button onClick={() => { setUser(null); setAccessToken(null); }}>Logout</button>
          </div>
        )}
      </div>
      
      {user && (
        <div style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
          
          <div style={{ flex: 1, padding: '15px', border: '1px solid #ccc', borderRadius: '5px' }}>
            <h3>Schedule an Event</h3>
            <form onSubmit={handleEventSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input type="text" name="title" placeholder="Event Title" value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} required />
              <input type="datetime-local" name="start_time" value={formData.start_time} onChange={e => setFormData({...formData, start_time: e.target.value})} required />
              <input type="email" name="email" placeholder="Reminder Email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} required />
              <input type="number" name="team_id" placeholder="Team ID (Optional)" value={formData.team_id} onChange={e => setFormData({...formData, team_id: e.target.value})} />
              <button type="submit">Add to Calendar</button>
            </form>
          </div>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <div style={{ padding: '15px', border: '1px solid #ccc', borderRadius: '5px' }}>
              <h3>Create a Team</h3>
              <form onSubmit={handleTeamSubmit} style={{ display: 'flex', gap: '10px' }}>
                <input type="text" placeholder="Team Name" value={teamName} onChange={e => setTeamName(e.target.value)} required />
                <button type="submit">Create</button>
              </form>
            </div>

            <div style={{ padding: '15px', border: '1px solid #ccc', borderRadius: '5px' }}>
              <h3>Add Team Member</h3>
              <form onSubmit={handleMemberSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <input type="number" placeholder="Team ID" value={memberData.team_id} onChange={e => setMemberData({...memberData, team_id: e.target.value})} required />
                <input type="email" placeholder="Member's Gmail" value={memberData.email} onChange={e => setMemberData({...memberData, email: e.target.value})} required />
                <select value={memberData.role} onChange={e => setMemberData({...memberData, role: e.target.value})}>
                  <option value="Administrator">Administrator</option>
                  <option value="Manager">Manager</option>
                  <option value="Employee">Employee</option>
                  <option value="Viewer">Viewer</option>
                </select>
                <button type="submit">Add Member</button>
              </form>
            </div>
          </div>

        </div>
      )}

      <div style={{ height: '500px' }}>
        <Calendar
          localizer={localizer}
          events={events}
          startAccessor="start"
          endAccessor="end"
          date={currentDate}
          onNavigate={(newDate) => setCurrentDate(newDate)}
          style={{ height: '100%' }}
        />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <Main />
    </GoogleOAuthProvider>
  )
}