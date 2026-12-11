// src/components/BottomControl.jsx
import React from 'react';

// The bottom dock: the one generator (one sentence -> whole diorama). Its height follows its content, so once a
// stage is made and the generator folds to one line the 3D view gets the rest of the screen. The AI settings button
// and the model / key summary are part of the generator itself.
export default function BottomControl({ dioramaPanel }) {
  return (
    <div className="bottom" id="ai-generation-panel">
      {dioramaPanel}
    </div>
  );
}
