import logo from '../assets/fpt-polytechnic.png'
import './BrandLogo.css'

export default function BrandLogo() {
  return <div className="brand-logo">
    <div className="brand-image">
      <img src={logo} width="1260" height="428" alt="FPT Education – FPT Polytechnic"/>
    </div>
    <small>Thanh Hóa</small>
  </div>
}
