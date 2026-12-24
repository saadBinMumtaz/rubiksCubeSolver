from backend.moves import getInverseMove


# Node in a doubly linked list representing one cube move.
# Each node links both backward (prev) and forward (next) so undo and redo are O(1).
class MoveNode:
    def __init__(self, move):
        self.move = move
        self.prev = None
        self.next = None


# Doubly linked list that stores the player's move history with Undo and Redo.
# Pointers:
# - head: first move in history
# - tail: last move in history (including undone redo nodes)
# - current: the active move right now (None means before the first move)
class MoveHistory:
    def __init__(self):
        self.head = None
        self.tail = None
        self.current = None
        self.size = 0

    # Append a new move right after current.
    # If the user previously undid moves, any old redo nodes after current are dropped.
    def addMove(self, move):
        node = MoveNode(move)

        if self.current is None:
            # History was empty or everything was undone back to the start
            self.head = node
            self.tail = node
            self.current = node
            self.size = 1
            return

        # Count and unlink any future redo nodes after current
        dropped = 0
        temp = self.current.next
        while temp is not None:
            dropped += 1
            temp = temp.next

        # Link the new node as the new tail and move current to it
        self.current.next = node
        node.prev = self.current
        self.tail = node
        self.current = node
        self.size = self.size - dropped + 1

    # Return True if current points to a move that can be undone - O(1)
    def canUndo(self):
        return self.current is not None

    # Return True if there is an undone node ahead of current - O(1)
    def canRedo(self):
        if self.head is None:
            return False
        if self.current is None:
            return True
        return self.current.next is not None

    # Move current one step backward (prev) and return the inverse move to revert the cube - O(1)
    def undo(self):
        if not self.canUndo():
            return None

        undoneMove = self.current.move
        self.current = self.current.prev
        return getInverseMove(undoneMove)

    # Move current one step forward (next) and return the move to re-apply to the cube - O(1)
    def redo(self):
        if not self.canRedo():
            return None

        if self.current is None:
            # Stepping forward from before the first move enters at head
            self.current = self.head
        else:
            self.current = self.current.next

        return self.current.move

    # Walk from head to current and return only the active moves - O(n)
    def getActiveMoves(self):
        if self.current is None:
            return []

        moves = []
        node = self.head
        while node is not None:
            moves.append(node.move)
            if node is self.current:
                break
            node = node.next
        return moves

    # Return the move at the current position, or None if empty
    def getCurrentMove(self):
        if self.current is None:
            return None
        return self.current.move

    # Return total number of moves stored in the list
    def getSize(self):
        return self.size

    # Check if the history has no moves
    def isEmpty(self):
        return self.head is None

    # Remove all moves from history
    def clear(self):
        self.head = None
        self.tail = None
        self.current = None
        self.size = 0

    # Walk from head to tail and return all moves as a plain list
    def toList(self):
        moves = []
        node = self.head
        while node is not None:
            moves.append(node.move)
            node = node.next
        return moves


if __name__ == "__main__":
    history = MoveHistory()
    assert history.isEmpty()
    assert history.getSize() == 0
    assert history.getCurrentMove() is None

    history.addMove("R")
    history.addMove("U")
    history.addMove("R'")
    assert not history.isEmpty()
    assert history.getSize() == 3
    assert history.getCurrentMove() == "R'"
    assert history.toList() == ["R", "U", "R'"]

    history.clear()
    assert history.isEmpty()
    assert history.toList() == []

    # Check undo and redo behavior
    history.addMove("R")
    history.addMove("U")
    history.addMove("F2")
    assert history.canUndo()
    assert not history.canRedo()

    assert history.undo() == "F2"
    assert history.undo() == "U'"
    assert history.getActiveMoves() == ["R"]
    assert history.canRedo()

    assert history.redo() == "U"
    assert history.getActiveMoves() == ["R", "U"]

    # Adding a new move after undo should drop the old redo branch ("F2")
    history.addMove("L'")
    assert not history.canRedo()
    assert history.toList() == ["R", "U", "L'"]
    assert history.getSize() == 3

    # Undo all the way to the beginning and redo back
    assert history.undo() == "L"
    assert history.undo() == "U'"
    assert history.undo() == "R'"
    assert not history.canUndo()
    assert history.undo() is None
    assert history.getActiveMoves() == []
    assert history.canRedo()
    assert history.redo() == "R"

    print("Linked list history checks OK")
